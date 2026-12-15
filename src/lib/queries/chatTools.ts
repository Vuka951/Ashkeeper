import { helpRequest } from "../utils/capabilities";
import {
  documentRequest,
  runDocument,
  noteReference,
  editLastNote,
} from "./documents";
import { followUp, runFollowUp, type ToolMemory } from "./toolMemory";
import { planWithTools, type PickCopies } from "./modelTools";
import {
  folderRequest,
  imageFolder,
  locationFor,
  type Location,
  type Hit,
} from "../utils/folders";
import { findFolders } from "./findFolders";
import { copyRequested, screenshotName } from "../utils/toolCatalog";
import { invoke } from "@tauri-apps/api/core";
import { reply } from "./desktop";
import { execute, type Folder, type Report } from "./agent";
import {
  imageRequest,
  namedCommand,
  stepsFor,
  intent,
  listResult,
  type Intent,
} from "../utils/toolRequest";
import type { Command } from "../utils/plan";

async function plan(
  model: string,
  task: string,
  commands: Command[],
  thinking: boolean,
): Promise<Intent> {
  const menu = commands.slice(0, 20);
  let raw = "";
  const complete = await reply({
    model,
    thinking,
    messages: [
      {
        role: "system",
        content:
          'Choose one tool for the user. Reply with one JSON object only. Use only a filename, no path. Examples:\nFind invoice files: {"kind":"find","value":"invoice"}\nMake a folder named Trip: {"kind":"create","value":"Trip"}\nFind my packing list and add a raincoat: {"kind":"edit","value":"packing","before":null,"after":"raincoat"}\nIn Plans.md change Monday to Friday: {"kind":"edit","value":"Plans.md","before":"Monday","after":"Friday"}\nUse null before only for appending new text. Use exact original and replacement text. Return {} for unsupported actions.' +
          (menu.length
            ? '\nFor a saved command return its number and just the argument from the user. Never put the command name in input. Example: if command 3 is "Start project" and the user says "Start a project called Atlas", return {"command":3,"input":"Atlas"}. If no argument is needed use "". Available commands:\n' +
              menu.map((c, i) => i + 1 + ". " + c.name).join("\n")
            : ""),
      },
      { role: "user", content: task },
    ],
    emit: (chunk) => {
      raw += chunk;
    },
  });
  if (!complete) throw Error("Stopped.");
  return intent(raw, menu, task);
}
export type Review = {
  allowed?: boolean;
  files: string[];
  after: string;
  before: string | null;
};
export type Choice = { file: string; after: string };
export type ToolInput = {
  proposal?: string;
  model: string;
  task: string;
  thinking: boolean;
  progress: (message: string) => void;
};
export async function runComputer({
  model,
  task,
  thinking,
  memory = {},
  proposal,
  connectedId,
  pick,
  progress,
  commands,
  connect,
  review,
  signal,
}: ToolInput & {
  commands: Command[];
  memory?: ToolMemory;
  connectedId?: string;
  pick: PickCopies;
  connect: (location?: Location, hit?: Hit) => Promise<Folder>;
  review: (request: Review) => Promise<Choice>;
  signal: AbortSignal;
}) {
  const log: string[] = [];
  function check() {
    if (signal.aborted) throw Error("Stopped.");
  }
  function record(message: string) {
    log.push(message);
    progress(log.join("\n\n"));
  }
  try {
    const help = helpRequest(task, commands);
    if (help) return help;
    progress("Choosing a command…");
    const note = noteReference(task);
    if (note) return await editLastNote(note, memory, connectedId);
    const follow = followUp(task);
    if (follow)
      return await runFollowUp(follow, memory, connectedId, pick, check);
    const named = namedCommand(task, commands);
    let connected: Folder | undefined;
    const images = imageRequest(task);
    const request = named ? undefined : folderRequest(task);
    const location =
      request?.kind === "location" ? request.location : locationFor(task);
    const desktop = location === "desktop";
    const getFolder = async () => {
      connected ??= await connect(location);
      check();
      if (desktop && !connected.desktop && copyRequested(task))
        throw Error(
          "Nothing copied. Disconnect this folder and choose Desktop.",
        );
      return connected;
    };
    const doc = !named && !request ? documentRequest(task) : undefined;
    if (doc) return await runDocument(doc, getFolder, memory, check);
    if (request?.kind === "use") {
      const hits = memory.hits;
      if (!hits?.length) return "Find a folder first, then choose its number.";
      if (request.index === undefined && hits.length !== 1)
        return "Which one? Say “Use folder” followed by its number.";
      const hit = hits[request.index ?? 0];
      if (!hit) return "Choose a number from the last folder search.";
      const chosen = await connect(undefined, hit);
      check();
      return "Connected to “" + chosen.path + "”.";
    }
    if (request?.kind === "location")
      return "Connected to “" + (await getFolder()).path + "”.";
    const searchFolders = async (query: string) => {
      progress("Looking for folders…");
      const id = location ? (await getFolder()).id : connectedId;
      return findFolders(query, id, memory, check);
    };
    if (request?.kind === "find") return await searchFolders(request.query);
    const target = images && !location ? imageFolder(task) : undefined;
    if (target) {
      const summary = await searchFolders(target);
      const hits = memory.hits;
      if (
        hits?.length !== 1 ||
        memory.last?.limited ||
        memory.last?.skipped ||
        hits[0].relative.split("/").at(-1)?.toLowerCase() !==
          target.toLowerCase()
      )
        return summary;
      connected = await connect(undefined, hits[0]);
      check();
    }
    if (
      /\b(copy|copies|duplicate|duplicates)\b/i.test(task) &&
      !copyRequested(task) &&
      !named
    )
      return "No copies made. Ask directly for a copy to use this command.";
    const action =
      images ??
      (named
        ? stepsFor(named.command, named.input)
        : ((await planWithTools({
            model,
            task,
            thinking,
            commands,
            connect: getFolder,
            searchFolders,
            proposal,
            memory,
            pick,
            record,
            check,
          })) ??
          (proposal
            ? { kind: "done" as const, text: "I couldn’t complete the search." }
            : await plan(model, task, commands, thinking))));
    if (action.kind === "done") return [...log, action.text].join("\n\n");
    check();
    const changesFiles =
      action.kind === "edit" ||
      (action.kind === "steps" &&
        action.steps.some((step) => step.kind !== "find"));
    if (
      changesFiles &&
      !named &&
      /\b(don['’]t|do not|not|never|avoid|without|instead of|how (?:to|can i|do i)|delete|remove|move|overwrite)\b/i.test(
        task,
      )
    )
      throw Error("Nothing changed. Ask directly for a single action.");
    if (
      action.kind === "edit" &&
      !/\b(add|append|put|replace|update|edit|change|write|correct|fix|insert|include|switch|set)\b/i.test(
        task,
      )
    )
      throw Error("Tell me what to change in the note.");
    if (
      action.kind === "steps" &&
      action.steps.some((step) => step.kind !== "find") &&
      !namedCommand(task, commands) &&
      !/\b(create|make|start|run|log|plan|add|append|write|record|save)\b/i.test(
        task,
      )
    )
      throw Error("Name the command to run or tell me what to write.");
    if (
      action.kind === "edit" &&
      action.before === null &&
      !/\b(add|append|insert|include|put|write)\b/i.test(task)
    )
      throw Error(
        "Tell me the exact text to replace, or ask me to append new text.",
      );
    const folder = await getFolder();
    check();
    const id = folder.id;
    if (action.kind === "images") {
      progress("Checking image extensions…");
      const result = await invoke<Report | null>("list_images", { id });
      if (!result) throw Error("Search canceled.");
      const screenshots =
        /\bscreenshots?\b/i.test(task) &&
        !/\b(images?|pictures?|photos?)\b/i.test(task);
      const what = screenshots ? "Screenshots by filename" : "Images";
      const names = screenshots
        ? result.matches.filter(screenshotName)
        : result.matches;
      memory.last = {
        kind: "files",
        names,
        limited: result.limited,
        skipped: result.skipped,
      };
      return (
        listResult(
          names,
          result.limited,
          result.skipped,
          what + (folder.desktop ? " on Desktop" : " in the selected folder"),
        ) + "\n\nBy extension, excluding hidden files and subfolders."
      );
    }
    if (action.kind === "steps") {
      await execute({
        id,
        steps: action.steps,
        signal,
        record: (step, r) => {
          if (step.kind === "find")
            memory.last = {
              kind: "files",
              names: r.matches,
              limited: r.limited,
              skipped: r.skipped,
            };
          if (step.kind === "create")
            memory.last = { kind: "folders", names: [step.value] };
          record(
            step.kind === "find"
              ? listResult(
                  r.matches,
                  r.limited,
                  r.skipped,
                  "Matching filenames",
                )
              : step.kind === "create"
                ? "Created folder “" + step.value + "”."
                : "Added text to “" + step.value + "”.",
          );
        },
      });
    } else {
      progress("Looking for “" + action.value + "”…");
      let found = await invoke<Report | null>("file_action", {
        id,
        action: { kind: "find", value: action.value },
      });
      if (!found) throw Error("Search canceled.");
      // A descriptive phrase can include "list" even when the file is packing.md.
      const shorter = action.value.replace(/\s+(list|note|file)$/i, "").trim();
      const broadened =
        !found.matches.length &&
        shorter !== action.value &&
        shorter.length >= 3;
      if (broadened) {
        check();
        found = await invoke<Report | null>("file_action", {
          id,
          action: { kind: "find", value: shorter },
        });
        if (!found) throw Error("Search canceled.");
      }
      memory.last = {
        kind: "files",
        names: found.matches,
        limited: found.limited,
        skipped: found.skipped,
      };
      const files = found.matches.filter((n) => /\.(md|txt)$/i.test(n));
      if (!files.length)
        throw Error("No matching .md or .txt note found. Nothing changed.");
      check();
      record(
        "Found " +
          files.length +
          " matching " +
          (files.length === 1 ? "note." : "notes.") +
          (found.limited || found.skipped ? " The search was incomplete." : ""),
      );
      const choice =
        found.edit_allowed &&
        !broadened &&
        files.length === 1 &&
        !found.limited &&
        !found.skipped
          ? { file: files[0], after: action.after }
          : await review({
              allowed: found.edit_allowed,
              files,
              before: action.before,
              after: action.after,
            });
      check();
      if (!files.includes(choice.file)) throw Error("Choose a search result.");
      const saved = await invoke<boolean>("edit_match", {
        id,
        edit: { file: choice.file, before: action.before, after: choice.after },
      });
      if (saved) memory.last = { kind: "files", names: [choice.file] };
      record(
        saved
          ? "Updated “" + choice.file + "”."
          : "Edit canceled. Nothing changed.",
      );
    }
  } catch (e) {
    record(String(e instanceof Error ? e.message : e));
  }
  return log.join("\n\n");
}
