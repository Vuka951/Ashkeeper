import type { WindowLine } from "./codeSource";
export type Edit = { line: number; before: string; after: string };
export class EditProblem extends Error {}
const invalid = (message: string): never => {
  throw new EditProblem(message);
};
const hidden =
  /[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b\u2028-\u202e\u2066-\u2069\ufeff\ud800-\udfff]/u;

// Bind every edit to the exact visible line at its original 1-based position.
// Reject a whole batch on a bad anchor rather than guessing a nearby location.
export function readEdits(raw: string, rows: WindowLine[]): Edit[] {
  if (raw.length > 12000) invalid("Change too large.");
  const fenced = raw.trim().match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i);
  let result;
  try {
    result = JSON.parse(fenced?.[1] ?? raw);
  } catch {
    return invalid("Return a single JSON edits object.");
  }
  if (
    !result ||
    Object.keys(result).length !== 1 ||
    !Array.isArray(result.edits) ||
    result.edits.length < 1 ||
    result.edits.length > 12
  )
    return invalid("Provide 1–12 line replacements.");
  const seen = new Set<number>();
  const edits: Edit[] = [];
  for (const item of result.edits) {
    if (
      !item ||
      typeof item !== "object" ||
      Object.keys(item).length !== 3 ||
      !Number.isInteger(item.line) ||
      typeof item.before !== "string" ||
      typeof item.after !== "string"
    )
      return invalid("Each edit needs only line, before and after.");
    const { line, before, after } = item;
    if (seen.has(line)) invalid("Use only one edit per line.");
    const original = rows.find(([n]) => n === line);
    if (!original) return invalid("Edit only displayed line numbers.");
    if (original[1] !== before)
      invalid(
        "Copy line " + line + " exactly into before, including indentation.",
      );
    if (hidden.test(after) || hidden.test(before))
      invalid("Hidden control characters in edit.");
    if (after.length > 4000 || after.split("\n").length > 60)
      invalid("Choose a smaller replacement.");
    seen.add(line);
    if (after !== before) edits.push({ line, before, after });
  }
  if (!edits.length) invalid("No line was changed.");
  return edits.sort((a, b) => a.line - b.line);
}
export function lineDiff(edit: Edit) {
  return [
    "- " + edit.before,
    ...edit.after.split("\n").map((line) => "+ " + line),
  ].join("\n");
}
