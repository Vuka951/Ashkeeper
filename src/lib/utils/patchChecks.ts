import { privateLocations } from "./sourcePrivacy";
import type { Hunk } from "./patchReview";

const hidden =
  /[\x00-\x08\x0b-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u;
export function visibleCharacters(text: string) {
  return Array.from(text, (c) =>
    hidden.test(c)
      ? "[U+" +
        c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0") +
        "]"
      : c,
  ).join("");
}
export function patchWarnings(part: Hunk) {
  const warnings: string[] = [];
  if (part.rows.some((row) => hidden.test(row)))
    warnings.push("Hidden control characters shown in brackets.");
  if (part.rows.some((row) => /^\+(?:<{7}|>{7}|={7})/.test(row)))
    warnings.push("Check possible conflict markers.");
  if (part.rows.some((row) => row[0] === "+" && /\s$/.test(row)))
    warnings.push("Added lines have trailing whitespace.");
  if (privateLocations({ name: "change", text: part.rows.join("\n") }).length)
    warnings.push("Possible private value. Inspect before sharing.");
  return warnings;
}
