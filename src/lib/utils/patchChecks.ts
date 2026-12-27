import { privateLocations } from "./sourcePrivacy";
import type { Hunk } from "./patchReview";

const hidden =
  /[\x00-\x08\x0b-\x1f\x7f-\x9f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/u;
export function visibleCharacters(text: string) {
  return text.replace(
    new RegExp(hidden.source, "gu"),
    (c) =>
      "[U+" +
      c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0") +
      "]",
  );
}
export function patchWarnings(part: Hunk) {
  const warnings: string[] = [];
  if (part.rows.some((row) => hidden.test(row)))
    warnings.push("Hidden control characters shown in brackets.");
  if (part.rows.some((row) => /^\+[ \t]*(?:<{7}|>{7}|={7})(?:\s|$)/.test(row)))
    warnings.push("Check possible conflict markers.");
  if (part.rows.some((row) => row[0] === "+" && /\s$/.test(row)))
    warnings.push("Added lines have trailing whitespace.");
  if (privateLocations({ name: "change", text: part.rows.join("\n") }).length)
    warnings.push("Possible private value. Inspect before sharing.");
  return warnings;
}

export function selectedChecks(hunks: Hunk[], selection: ReadonlySet<number>) {
  let inserted = 0,
    deleted = 0,
    context = 0;
  for (const [i, h] of hunks.entries()) {
    if (!selection.has(i)) continue;
    for (const row of h.rows) {
      if (row[0] === "+") inserted++;
      else if (row[0] === "-") deleted++;
      else context++;
    }
  }
  return { inserted, deleted, context };
}
