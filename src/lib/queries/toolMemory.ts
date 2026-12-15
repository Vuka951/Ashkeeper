import type { Hit } from "../utils/folders";
import { invoke } from "@tauri-apps/api/core";
import { listResult } from "../utils/toolRequest";
import { originals } from "../utils/toolCatalog";
import type { PickCopies } from "./modelTools";

// Lifetime is the current connection. Never rebuild a receipt from chat text.
type ResultSet = {
  names: string[];
  limited?: boolean;
  skipped?: number;
  kind: "files" | "copies" | "moved" | "folders";
};
export type ToolMemory = {
  hits?: Hit[];
  last?: ResultSet;
  copies?: { id: string; receipt: string; names: string[] };
};
type CopyReport = { created: string[]; error?: string; receipt?: string };
export function rememberCopies(
  memory: ToolMemory,
  id: string,
  report: CopyReport,
) {
  memory.last = { kind: "copies", names: report.created };
  memory.copies =
    report.receipt && !report.error && report.created.length
      ? { id, receipt: report.receipt, names: report.created }
      : undefined;
}

const move =
  /^(?:move|put|place|transfer|file)\s+(?:all\s+)?(?:(?:those|these|the|both|my|those two|the two|both of those|both of the)\s+)?(copies|duplicates|them|those|these)\s+(?:in|into|to|inside|under)\s+(?:(?:a|the|an)\s+)?(?:(new|existing)\s+)?(?:(?:folder|directory)(?:\s+(?:named|called))?\s+)?(.+)$/iu;
function clean(task: string) {
  return task
    .trim()
    .replace(
      /^(?:(?:now|then|please|and|next|can you|could you|would you|will you)[, ]+)+/i,
      "",
    )
    .replace(/[.!?]+$/, "")
    .trim();
}
function destination(raw: string) {
  const name = raw
    .trim()
    .replace(
      /^(?:"([^"]+)"|“([^”]+)”|'([^']+)')$/,
      (_, a, b, c) => a ?? b ?? c,
    );
  if (
    !/^[\p{L}\p{N}_()-][\p{L}\p{N} ._()-]{0,79}$/u.test(name) ||
    /[. ]$/.test(name) ||
    /\b(and|except|unless|but|instead|without|overwrite|delete|then|please|if|or|on my|in my|called|named|folder|directory)\b/i.test(
      name,
    )
  )
    return;
  return name;
}

export function followUp(task: string) {
  const text = clean(task);
  const match = move.exec(text);
  if (match)
    return {
      kind: "move" as const,
      folder: destination(match[3]),
      newFolder: match[2]?.toLowerCase() === "new",
      explicit: /copies|duplicates/i.test(match[1]),
      pair: /\b(both|two)\b/i.test(text),
    };
  if (
    /^(?:move|put|place|transfer|file)\b.*\b(copies|duplicates|those|them|these)\b/i.test(
      text,
    )
  )
    return { kind: "unclear" as const };
  if (
    /^(?:duplicate|copy|make copies of) (?:both of |all of |all )?(?:those|these|them|both)(?: (?:files|images|screenshots|photos|pictures|results))?$/i.test(
      text,
    )
  )
    return { kind: "copy" as const };
  if (
    /^(?:(?:show|list|repeat)(?: me)? (?:them|those|the results|the last results|those copies|the copies)(?: again)?|what did you (?:find|copy|move)|how many (?:did you (?:find|copy|move)|were there|are there)|where did you move them)$/i.test(
      text,
    )
  )
    return { kind: "recall" as const, copies: /\b(copy|copies)\b/i.test(text) };
}

export async function runFollowUp(
  action: NonNullable<ReturnType<typeof followUp>>,
  memory: ToolMemory,
  connectedId: string | undefined,
  pick: PickCopies,
  check: () => void,
) {
  const { copies, last } = memory;
  const missing =
    "I don’t have those results in this chat. Run the search or make the copies here first.";
  if (action.kind === "recall") {
    if (action.copies && copies)
      return listResult(copies.names, false, 0, "Latest copies");
    if (
      !last ||
      (action.copies && last.kind !== "copies" && last.kind !== "moved")
    )
      return missing;
    return listResult(
      last.names,
      !!last.limited,
      last.skipped ?? 0,
      "Last results",
    );
  }
  if (action.kind === "copy") {
    if (!connectedId || last?.kind !== "files") return missing;
    const candidates = originals(last.names).filter((n) => supported.test(n));
    if (!candidates.length) return "No eligible files directly in this folder.";
    const selected = await pick(
      candidates,
      candidates.length <= 10 ? candidates : [],
    );
    check();
    if (!selected.length || selected.some((n) => !candidates.includes(n)))
      return "No copies made.";
    return makeCopies(memory, connectedId, selected, true);
  }
  if (action.kind === "unclear" || !action.folder)
    return "Which folder should hold the copies? Try “Move those copies into a new folder called Archive.”";
  if (!copies || copies.id !== connectedId) return missing;
  if (action.pair && copies.names.length !== 2)
    return "The last set didn’t contain exactly two copies. Nothing moved.";
  if (!action.explicit && last?.kind !== "copies")
    return "I can move the last copies I made. Say “move those copies” and give me a folder name.";
  check();
  const report = await invoke<{ moved: string[]; error?: string } | null>(
    "move_copies",
    {
      id: connectedId,
      receipt: copies.receipt,
      folder: action.folder,
      newFolder: action.newFolder,
      review: false,
    },
  );
  if (!report) return "Move canceled. The copies are still in place.";
  memory.copies = undefined;
  memory.last = { kind: "moved", names: report.moved };
  return (
    listResult(report.moved, false, 0, "Moved copies") +
    (report.error ? "\n\n" + report.error : "")
  );
}

export async function makeCopies(
  memory: ToolMemory,
  id: string,
  names: string[],
  review: boolean,
) {
  memory.copies = undefined;
  const report = await invoke<CopyReport | null>("duplicate_files", {
    id,
    names,
    review,
  });
  if (!report) return "Copy canceled.";
  rememberCopies(memory, id, report);
  const summary = report.created.length
    ? listResult(report.created, false, 0, "Created and verified copies")
    : "No copies made.";
  return summary + (report.error ? "\n\n" + report.error : "");
}
export const supported =
  /\.(?:png|jpe?g|jfif|webp|gif|heic|heif|avif|bmp|tiff?|svg|ico|dng|apng|jxl|raw|cr2|nef|arw|psd|cr3|orf|raf|rw2|svgz|jp2|exr|jpe|txt|md|pdf|csv)$/i;
