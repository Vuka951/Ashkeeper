const code =
  /\.(?:[cm]?[jt]sx?|py|rs|go|java|c|cc|cpp|h|hpp|swift|rb|php|kt|sql|css|sh|cs|toml|json|ya?ml|log)$/i;

// Use exact 1-based positions for line requests. Avoid splitting large
// notebooks, logs or minified files into a second array of every line.
export function codeExcerpt(
  name: string,
  source: string,
  question: string,
  limit: number,
) {
  if (!code.test(name)) return;
  const match = question.match(
    /\blines?\s+#?(\d{1,8})(?:\s*(?:to|through|[-–])\s*(\d{1,8}))?\b/i,
  );
  if (!match) return;
  const first = Number(match[1]),
    last = Number(match[2] ?? first);
  if (first < 1 || last < first)
    return "Invalid line range. Use ascending line numbers starting at 1.";
  const start = Math.max(1, first - (match[2] ? 0 : 4));
  const end = last + (match[2] ? 0 : 4);
  let pos = 0,
    number = 1;
  const lines: string[] = [];
  let remaining = limit * 950;
  while (pos < source.length && number <= end) {
    const newline = source.indexOf("\n", pos);
    const stop = newline < 0 ? source.length : newline;
    if (number >= start) {
      const prefix = number + " | ";
      const length =
        number < first
          ? Math.min(110, stop - pos)
          : Math.min(stop - pos, Math.max(0, remaining - prefix.length - 2));
      const clipped = length < stop - pos;
      const row =
        prefix +
        source.slice(pos, pos + length).replace(/\r$/, "") +
        (clipped ? "…" : "");
      lines.push(row);
      remaining -= row.length + 1;
      if (remaining < 24 || (clipped && number >= first))
        return lines.join("\n") + "\n[Excerpt cut short]";
    }
    pos = stop + 1;
    number++;
  }
  if (number <= first)
    return (
      "Requested line " +
      first +
      " is beyond the end of the file (" +
      (number - 1) +
      " lines)."
    );
  if (number <= last) lines.push("[End of file]");
  return lines.join("\n");
}
