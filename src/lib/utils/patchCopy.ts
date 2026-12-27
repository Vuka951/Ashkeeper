import { privateLocations } from "./sourcePrivacy";
import { codeLines } from "./codeSource";
import type { Attachment } from "../types/chat";
import type { FilePatch } from "./patchReview";
import { patchWarnings } from "./patchChecks";

export type SourceCopy = { name: string; text: string };

export function checkCopy(
  file: FilePatch,
  original: SourceCopy,
  include?: ReadonlySet<number>,
) {
  if (!original.name || original.name !== file.name.split("/").at(-1))
    throw Error("Choose the matching original filename.");
  const { text } = original;
  if (text.length > 500000 || /[\x00]|\r(?!\n)/.test(text))
    throw Error("Choose plain UTF-8 text up to 500,000 characters.");
  const eol = text.includes("\r") ? "\r\n" : "\n";
  if (eol === "\r\n" && /(^|[^\r])\n/.test(text))
    throw Error("Mixed line endings. Choose one line ending throughout.");
  const lines = text ? text.split(eol, 30001) : [];
  if (lines.length > 30000)
    throw Error("Review fewer than 30,000 lines at once.");
  if (text.endsWith(eol)) lines.pop();
  const result: string[] = [];
  let cursor = 0;
  let bare = !!text && !text.endsWith(eol);
  const warnings = new Set<string>();
  for (const [index, h] of file.hunks.entries()) {
    const start = h.from - Number(h.removed > 0);
    if (start > lines.length || start < cursor)
      throw Error("The changed region is outside the original.");
    if (!h.removed)
      throw Error("An insertion without surrounding lines cannot be verified.");
    const end = start + h.removed;
    if (
      (h.oldBare && end !== lines.length) ||
      (h.newBare && end !== lines.length)
    )
      throw Error("End of file does not match.");
    if (end === lines.length && bare !== !!h.oldBare)
      throw Error("The original final newline differs.");
    const take = !include || include.has(index);
    result.push(...lines.slice(cursor, start));
    cursor = start;
    for (const row of h.rows) {
      const value = row.slice(1);
      if (row[0] !== "+") {
        if (lines[cursor] !== value)
          throw Error(
            "Original differs at line " + (cursor + 1) + ". No changes made.",
          );
        cursor++;
      }
      if (take ? row[0] !== "-" : row[0] !== "+") result.push(value);
    }
    if (take) {
      if (end === lines.length) bare = !!h.newBare;
      for (const warning of patchWarnings(h)) warnings.add(warning);
    }
  }
  result.push(...lines.slice(cursor));
  const revised = result.join(eol) + (bare || !result.length ? "" : eol);
  if (revised.length > 500000) throw Error("The proposed copy is too large.");
  if (revised === text)
    throw Error(
      "No text changes remain. Line endings follow the chosen original.",
    );
  const locations = privateLocations({ name: "Revised copy", text: revised });
  for (const location of locations)
    warnings.add(
      location + " · Possible private value. Review before sharing.",
    );
  return { text: revised, warnings: [...warnings] };
}
export async function readOriginal(file: File) {
  if (file.size > 1000000) throw Error("Choose up to 1 MB of UTF-8 text.");
  const bytes = await file.arrayBuffer();
  const text = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(bytes);
  return { text, name: file.name };
}

// A replacement attachment is still a draft. Never submit it or import the
// patch's directory into the file picker.
export function reviewedSource(
  file: FilePatch,
  text: string,
): Attachment | undefined {
  const name = file.name.split("/").at(-1)!;
  const bom = text.startsWith("\ufeff");
  const input = {
    name,
    text: bom ? text.slice(1) : text,
    ...(bom ? { bom } : {}),
  };
  if (codeLines(input).error) return;
  return {
    ...input,
    coverage:
      "Revised copy. Open Code workshop or ask about up to four excerpts.",
  };
}
