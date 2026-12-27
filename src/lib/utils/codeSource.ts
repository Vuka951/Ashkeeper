export type Source = { name: string; text: string; bom?: boolean };
export type WindowLine = [number, string];
const filePattern =
  /\.(?:[cm]?[jt]sx?|py|rs|go|java|c|cc|cpp|h|hpp|swift|rb|php|kt|sql|css|sh|cs|toml|json|ya?ml|lua|vue|svelte|dart|scala|r|xml|md|txt)$/i;
export function isSource(source: Source) {
  return filePattern.test(source.name) && !!source.text;
}

// Reject control sequences that could disguise the displayed diff.
export const hiddenCode =
  /[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f-\x9f\u061c\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff\ud800-\udfff]/u;
export function codeLines(source: Source) {
  if (!isSource(source) || source.text.length > 240000)
    return {
      error: "Choose a UTF-8 source file up to 240,000 characters.",
    } as const;
  if (
    /\r(?!\n)/.test(source.text) ||
    (source.text.includes("\r") && /(^|[^\r])\n/.test(source.text))
  )
    return { error: "Use consistent LF or CRLF line endings." } as const;
  if (
    hiddenCode.test(source.text) ||
    hiddenCode.test(source.name) ||
    /[\t\r\n]/.test(source.name)
  )
    return {
      error: "Remove hidden control characters before editing this source.",
    } as const;
  const eol = source.text.includes("\r") ? "\r\n" : "\n";
  const lines = source.text.split(eol, 12001);
  if (lines.length > 12000)
    return {
      error: "Choose a source file with at most 12,000 lines.",
    } as const;
  return { eol, lines };
}

// Start on an explicit line or the best matching identifier. Only complete
// lines can be shown to a model for editing.
export function locateLine(lines: string[], goal: string) {
  const match = goal.match(/\blines?\s+#?(\d{1,8})\b/i);
  if (match) return Math.min(lines.length, Math.max(1, Number(match[1])));
  const terms = [
    ...new Set(
      goal
        .slice(0, 600)
        .toLowerCase()
        .match(/[\p{L}\p{N}_]{3,}/gu),
    ),
  ]
    .filter(
      (t) =>
        ![
          "the",
          "this",
          "for",
          "and",
          "with",
          "that",
          "line",
          "fix",
          "add",
        ].includes(t),
    )
    .slice(0, 10);
  let best = 0,
    focus = 1;
  for (let i = 0; terms.length && i < lines.length; i++) {
    const row = lines[i].toLowerCase();
    const score = terms.reduce((s, t) => s + (row.includes(t) ? 1 : 0), 0);
    if (score > best) {
      best = score;
      focus = i + 1;
      if (score === terms.length) break;
    }
  }
  return focus;
}
export function lineWindow(lines: string[], focus: number, budget = 2400) {
  if (!Number.isInteger(focus) || focus < 1 || focus > lines.length) return [];
  const rows: WindowLine[] = [];
  let left = focus - 1,
    right = focus;
  let before = true,
    after = true;
  while (rows.length < 48 && (before || after)) {
    const back = before && (!after || rows.length % 2 === 0);
    const i = back ? left-- : right++;
    const row: WindowLine = [i + 1, lines[i]];
    const cost =
      lines[i] === undefined ? Infinity : JSON.stringify(row).length + 1;
    if (cost > budget) {
      if (!rows.length) break;
      if (back) before = false;
      else after = false;
      continue;
    }
    budget -= cost;
    if (back) rows.unshift(row);
    else rows.push(row);
  }
  return rows;
}

// A second attachment is opt-in. It contributes evidence, never edit anchors.
export function referenceExcerpt(file: Source, goal: string, budget: number) {
  const source = codeLines(file);
  if (!source.lines) return;
  const focus = locateLine(
    source.lines,
    goal.replace(/\blines?\s+#?\d+\b/gi, ""),
  );
  const rows = lineWindow(source.lines, focus, Math.floor(budget / 3));
  if (!rows.length) return;
  return {
    name: file.name,
    lines: rows.map(([n, s]) => n + " | " + s).join("\n"),
  };
}
