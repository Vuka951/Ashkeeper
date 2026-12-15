import { invoke } from "@tauri-apps/api/core";
import { listResult } from "../utils/toolRequest";
import type { ToolMemory } from "./toolMemory";
import type { Folder, Report } from "./agent";

type Action =
  | { kind: "open" | "preview" | "details" }
  | { kind: "create_note"; text: string }
  | { kind: "rename"; to: string };
export type DocumentTask = { target: string; request: Action } | { list: true };
const unquote = (s: string) => s.trim().replace(/^["'“‘]|["'”’]$/g, "");
export function documentRequest(task: string): DocumentTask | undefined {
  const text = task
    .trim()
    .replace(
      /^(?:(?:please|now|then|can you|could you|would you|will you)[, ]+)+/i,
      "",
    )
    .replace(/[.!?]+$/, "");
  const chained =
    /^(?:find|locate|search for) (.+?) and (?:then )?(open|check|preview|read) (?:it|the file)$/i.exec(
      text,
    );
  if (chained) return documentRequest(chained[2] + " " + chained[1]);
  const body = text.replace(
    /\s+(?:on|in|from|under|inside) (?:(?:my|the) )?(?:desktop|downloads|documents|pictures|music|videos|this folder|that folder|current folder)(?: folder)?$/i,
    "",
  );
  if (
    /^(?:(?:show|list|display)(?: me)?|what (?:are the|are my)|what) (?:all )?(?:the |my )?files(?: (?:i have|do i have|are there|are|there|here))?$|^what(?:'s| is)(?: there)?$/i.test(
      body,
    ) &&
    (text !== body || /files/i.test(body))
  )
    return { list: true };
  if (
    /\b(and then|instead of|do not|don't|except|without|overwrite|delete|remove)\b/i.test(
      body,
    )
  )
    return;
  const create =
    /^(?:create|make|start) (?:(?:a|new|a new) )?(?:(?:text |markdown )?(?:note|file) (?:named |called )?)?(.+?\.(?:md|txt)["”']?)(?: (?:with (?:the )?(?:text |content )?|containing |saying )(.+))?$/i.exec(
      body,
    );
  if (create)
    return {
      target: unquote(create[1]),
      request: { kind: "create_note", text: unquote(create[2] ?? "") },
    };
  const rename =
    /^(?:rename|reanem|re name) (?:the file )?(.+?) (?:to|as) (.+)$/i.exec(
      body,
    );
  if (rename)
    return {
      target: unquote(rename[1]),
      request: { kind: "rename", to: unquote(rename[2]) },
    };
  const use =
    /^(open|preview|read|check|inspect|show (?:me )?(?:the )?(?:details|size|contents) of|how big is|when was) (?:the file (?:called |named )?)?(.+?)(?: last modified)?$/i.exec(
      body,
    );
  if (
    !use ||
    /\b(and|folder|directory|http|https|website|app|terminal|browser|code for)\b/i.test(
      use[2],
    )
  )
    return;
  const target = unquote(use[2]);
  if (
    !/\.[\p{L}\d]{1,10}$/u.test(target) &&
    !reference(target) &&
    !(text !== body && /^(?:open|preview|inspect)$/i.test(use[1]))
  )
    return;
  return {
    target,
    request: {
      kind: /^open/i.test(use[1])
        ? "open"
        : /^(?:preview|read)|contents/i.test(use[1])
          ? "preview"
          : "details",
    },
  };
}

function reference(name: string) {
  return /^(?:(?:it|that|this|that one|this one)(?: file| note)?|(?:the )?(?:first|second|third|last)(?: one| file| result)?|(?:file |result )?#?\d{1,4})$/i.test(
    name,
  );
}
function pick(name: string, names: string[]) {
  const n = name.toLowerCase();
  if (n.includes("last")) return names.at(-1);
  const digits = n.match(/\d+/);
  if (digits) return names[Number(digits[0]) - 1];
  if (/first|second|third/.test(n))
    return names[n.includes("third") ? 2 : n.includes("second") ? 1 : 0];
  return names.length === 1 ? names[0] : undefined;
}
function safe(n: string) {
  return n.replace(/[\p{Cc}\x60]/gu, "�");
}

export async function runDocument(
  task: DocumentTask,
  connect: () => Promise<Folder>,
  memory: ToolMemory,
  check: () => void,
) {
  if ("list" in task) {
    const { id } = await connect();
    const report = await invoke<Report | null>("list_files", { id });
    check();
    if (!report) return "Listing canceled.";
    memory.last = {
      kind: "files",
      names: report.matches,
      limited: report.limited,
      skipped: report.skipped,
    };
    return listResult(
      report.matches,
      report.limited,
      report.skipped,
      "Files in this folder",
    );
  }
  const { request, target } = task;
  const creating = request.kind === "create_note";
  const ref = !creating && reference(target);
  if (!target || /[\\/\p{Cc}]/u.test(target) || target.length > 80)
    return "Give me a single filename without a path.";
  if (ref && !memory.last?.names.length)
    return "Find or list the file first, then tell me which result you mean.";
  const { id } = await connect();
  let file = target;
  if (!creating) {
    if (ref) {
      const result = memory.last;
      if (!result || result.kind === "folders")
        return "Find or list a file first.";
      const chosen = pick(target, result.names);
      if (!chosen) return "Which file? Try “Open file 2” or use the filename.";
      file = chosen;
    }
    if (!ref || memory.last?.kind !== "files") {
      const name = file.split(/[/\\]/).at(-1)!;
      const report = await invoke<Report | null>("file_action", {
        id,
        action: { kind: "find", value: name },
      });
      check();
      if (!report) return "Search canceled.";
      const exact = report.matches.filter(
        (n) => n.split(/[/\\]/).at(-1)?.toLowerCase() === name.toLowerCase(),
      );
      const matches = exact.length ? exact : report.matches;
      memory.last = {
        kind: "files",
        names: matches,
        limited: report.limited,
        skipped: report.skipped,
      };
      if (!matches.length) return "No matching file found.";
      if (
        matches.length !== 1 ||
        report.limited ||
        report.skipped ||
        (ref && matches[0] !== file)
      )
        return listResult(
          matches,
          report.limited,
          report.skipped,
          "Choose a file by number",
        );
      file = matches[0];
    }
  }
  check();
  const result = await invoke<{
    file: string;
    bytes: number;
    modified: number | null;
    text?: string;
    truncated?: boolean;
  } | null>("document", { id, file, request });
  if (!result) return "Canceled. Nothing changed.";
  memory.last = { kind: "files", names: [result.file] };
  const name = "\x60" + safe(result.file) + "\x60";
  switch (request.kind) {
    case "open":
      return "Sent " + name + " to the default app.";
    case "rename":
      return "Renamed \x60" + safe(file) + "\x60 to " + name + ".";
    case "create_note":
      return "Created " + name + ".";
    case "details":
      return (
        name +
        " · " +
        result.bytes.toLocaleString() +
        " bytes" +
        (result.modified != null
          ? " · Modified " + new Date(result.modified * 1000).toLocaleString()
          : "")
      );
    case "preview": {
      const text = result.text ?? "";
      if (!text) return name + " is empty.";
      const fence = "\x60".repeat(
        Math.max(
          3,
          ...(text.match(/\x60+/g) ?? []).map((run) => run.length + 1),
        ),
      );
      return (
        name +
        (result.truncated ? " · First 16 KiB" : "") +
        "\n\n" +
        fence +
        "\n" +
        text +
        "\n" +
        fence
      );
    }
  }
}

export function noteReference(task: string) {
  const text = task
    .trim()
    .replace(/^(?:(?:please|now|then|can you|could you|would you)[, ]+)+/i, "");
  const append =
    /^(?:append|add) (.+?) to (?:it|that note|this note|that file|this file)[.!?]*$/i.exec(
      text,
    );
  if (append) return { before: null, after: unquote(append[1]) };
  const replace =
    /^(?:replace|change) (.+?) (?:with|to) (.+?) in (?:it|that note|this note|that file|this file)[.!?]*$/i.exec(
      text,
    );
  if (replace)
    return { before: unquote(replace[1]), after: unquote(replace[2]) };
}

export async function editLastNote(
  edit: { before: string | null; after: string },
  memory: ToolMemory,
  id: string | undefined,
) {
  const last = memory.last;
  if (
    !id ||
    last?.kind !== "files" ||
    last.names.length !== 1 ||
    last.limited ||
    last.skipped ||
    !/\.(md|txt)$/i.test(last.names[0])
  )
    return "Which note? Give me one .txt or .md filename.";
  const file = last.names[0];
  const saved = await invoke<boolean>("edit_match", {
    id,
    edit: { file, ...edit },
  });
  return saved
    ? "Updated “" + safe(file) + "”."
    : "Edit canceled. Nothing changed.";
}
