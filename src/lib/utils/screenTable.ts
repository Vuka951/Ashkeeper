// Treat OCR as untrusted text. Guess columns only for consistently
// delimited selections. Never fill gaps or invent column names.
export function screenTable(text: string) {
  const lines = text.split("\n");
  if (text.length > 8000 || lines.length < 2 || lines.length > 120) return;
  const delimiter = text.includes("\t")
    ? /\t/
    : text.includes("|")
      ? /\|/
      : / {2,}/;
  const wrapped = lines.every(
    (line) =>
      line.startsWith("|") && line.endsWith("|") && !line.includes("\t"),
  );
  const rows = lines.map((line) =>
    (wrapped ? line.slice(1, -1) : line)
      .split(delimiter)
      .map((cell) => cell.trim()),
  );
  const width = rows[0].length;
  if (
    width < 2 ||
    width > 12 ||
    rows.length * width > 400 ||
    rows.some(
      (row) =>
        row.length !== width || row.some((cell) => !cell || cell.length > 300),
    )
  )
    return;
  return rows;
}

// Export strict tab-delimited text. Escape punctuation at cell starts as
// plain text and reject ambiguous quoted or multiline records.
export function tableText(rows: string[][]) {
  const result = rows.map((row) =>
    row.map((raw) => {
      const cell = raw.trim();
      if (
        !cell ||
        cell.length > 300 ||
        /["\p{Cc}\p{Cf}\u2028\u2029]/u.test(raw)
      )
        return "";
      return /^[\p{L}\p{N}']/u.test(cell) ? cell : "'" + cell;
    }),
  );
  if (result.some((row) => row.some((cell) => !cell))) return;
  const text = result.map((row) => row.join("\t")).join("\n");
  return text.length <= 8000 ? text : undefined;
}
