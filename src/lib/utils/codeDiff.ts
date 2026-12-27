import type { Source } from "./codeSource";
import type { Edit } from "./codeEdits";

export const patchName = (name: string) =>
  name === name.trim() &&
  /^[\p{L}\p{N}_][\p{L}\p{N}\p{M}_. -]{0,119}$/u.test(name)
    ? name
    : "source.txt";

function rows(text: string) {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}
function emit(row: string) {
  return row.endsWith("\n") ? row : row + "\n\\ No newline at end of file\n";
}

// Build bounded context directly from validated, sorted line edits, with no
// quadratic sequence comparison. Preserve CRLF, BOM and terminal newline state.
export function unifiedDiff(file: Source, selected: Edit[]) {
  const name = patchName(file.name);
  const marker = file.bom ? "\ufeff" : "";
  const original = rows(marker + file.text);
  const eol = file.text.includes("\r\n") ? "\r\n" : "\n";
  const edits = new Map<number, string>();
  const hunks: { start: number; end: number }[] = [];
  for (const { line, after } of selected) {
    const i = line - 1;
    edits.set(i, after);
    const start = Math.max(0, i - 3),
      end = Math.min(original.length - 1, i + 3);
    const last = hunks.at(-1);
    if (last && start <= last.end + 1) last.end = end;
    else hunks.push({ start, end });
  }
  const target = name.includes(" ") ? name + "\t" : name;
  let diff = "--- a/" + target + "\n+++ b/" + target + "\n",
    offset = 0;
  for (const { start, end } of hunks) {
    const body: string[] = [],
      added: string[] = [];
    const count = end - start + 1;
    let revised = count;
    // Editing the empty line after a terminal LF is an insertion at EOF.
    const extra = end === original.length - 1 && edits.has(end + 1) ? 1 : 0;
    for (let i = start; i <= end + extra; i++) {
      const after = edits.get(i);
      if (after === undefined) {
        body.push(...added, " " + emit(original[i]));
        added.length = 0;
        continue;
      }
      const before = original[i];
      if (before) {
        body.push("-" + emit(before));
        revised--;
      }
      const replacement =
        (i === 0 ? marker : "") +
        after.replaceAll("\n", eol) +
        (before?.endsWith("\n") ? eol : "");
      for (const row of rows(replacement)) {
        added.push("+" + emit(row));
        revised++;
      }
    }
    diff +=
      "@@ -" +
      (start + 1) +
      "," +
      count +
      " +" +
      (start + 1 + offset) +
      "," +
      revised +
      " @@\n" +
      body.join("") +
      added.join("");
    offset += revised - count;
  }
  return diff;
}
