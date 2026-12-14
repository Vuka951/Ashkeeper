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
): Promise<Intent> {
  if (imageRequest(task))
    return { kind: "images", desktop: /\bdesktop\b/i.test(task) };
  const named = namedCommand(task, commands);
  if (named) return stepsFor(named.command, named.input);
  const menu = commands.slice(0, 20);
  let raw = "";
  const complete = await reply({
    model,
    thinking: false,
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
export type Review = { files: string[]; after: string; before: string | null };
export type Choice = { file: string; after: string };
export type ToolInput = {
  model: string;
  task: string;
  progress: (message: string) => void;
};
export async function runComputer({
  model,
  task,
  progress,
  commands,
  connect,
  review,
  signal,
  automatic,
}: ToolInput & {
  commands: Command[];
  connect: (desktop: boolean) => Promise<Folder>;
  review: (request: Review) => Promise<Choice>;
  signal: AbortSignal;
  automatic: boolean;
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
    progress("Choosing a command…");
    const action = await plan(model, task, commands);
    check();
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
    const folder = await connect(action.kind === "images" && action.desktop);
    check();
    const id = folder.id;
    if (action.kind === "images") {
      progress("Checking image extensions…");
      const result = await invoke<Report | null>("list_images", { id });
      if (!result) throw Error("Search canceled.");
      return (
        listResult(
          result.matches,
          result.limited,
          result.skipped,
          folder.desktop
            ? "Images on Desktop"
            : "Images in the selected folder",
        ) + "\n\nBy extension, excluding hidden files and subfolders."
      );
    }
    if (action.kind === "steps") {
      await execute({
        id,
        steps: action.steps,
        signal,
        record: (step, r) =>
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
          ),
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
        automatic &&
        !broadened &&
        files.length === 1 &&
        !found.limited &&
        !found.skipped
          ? { file: files[0], after: action.after }
          : await review({ files, before: action.before, after: action.after });
      check();
      if (!files.includes(choice.file)) throw Error("Choose a search result.");
      const saved = await invoke<boolean>("edit_match", {
        id,
        edit: { file: choice.file, before: action.before, after: choice.after },
      });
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
