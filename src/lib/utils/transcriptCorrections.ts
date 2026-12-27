export const transcriptLimit = 16000;
export type Correction = { from: string; to: string };
export function readCorrections(value: unknown) {
  if (value === null) return [];
  if (!Array.isArray(value) || value.length > 32)
    throw Error("Keep up to 32 corrections.");
  const unique = new Set<string>();
  return value.map((rule): Correction => {
    if (
      !rule ||
      typeof rule.from !== "string" ||
      typeof rule.to !== "string" ||
      !rule.from.trim() ||
      !rule.to.trim() ||
      rule.from.length > 80 ||
      rule.to.length > 80 ||
      /[\x00-\x1f\x7f]/.test(rule.from + rule.to)
    )
      throw Error("Use one line of up to 80 characters per phrase.");
    const from = rule.from.trim();
    const key = from.toLowerCase();
    if (unique.has(key)) throw Error("This phrase already has a correction.");
    unique.add(key);
    return { from, to: rule.to.trim() };
  });
}
// Escape literal phrases and replace once, longest first. Replacement text
// cannot introduce another rule or a regular-expression substitution.
export function correctTranscript(text: string, rules: Correction[]) {
  if (text.length > transcriptLimit)
    throw Error("Shorten this transcript before applying corrections.");
  const ordered = readCorrections(rules).sort(
    (a, b) => b.from.length - a.from.length,
  );
  if (!ordered.length) return text;
  const replacements = new Map(
    ordered.map((r) => [r.from.toLowerCase(), r.to]),
  );
  const words = ordered
    .map(({ from }) => from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const boundary = "[\\p{L}\\p{N}\\p{M}_]";
  const match = new RegExp(
    "(?<!" + boundary + ")(?:" + words + ")(?!" + boundary + ")",
    "giu",
  );
  let size = text.length;
  return text.replace(match, (word) => {
    const replacement = replacements.get(word.toLowerCase()) ?? word;
    size += replacement.length - word.length;
    if (size > transcriptLimit)
      throw Error("These corrections would make the transcript too long.");
    return replacement;
  });
}
