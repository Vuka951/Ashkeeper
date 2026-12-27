export type DataRow = { record: number; cells: string[] };
export type DataTable = { headers: string[]; rows: DataRow[] };

// RFC-style quoted fields, doubled quotes and embedded newlines. Refuse
// malformed rows rather than shifting values into an unrelated column.
export function readTable(raw: string, separator: string): DataTable {
  if (raw.length > 1000000 || /[\0]|\r(?!\n)/.test(raw))
    throw Error(
      "Choose UTF-8 data up to one million characters with LF or CRLF endings.",
    );
  const text = raw.replaceAll("\r\n", "\n");
  const lines: string[][] = [];
  let record: string[] = [],
    value = "",
    quoted = false,
    closed = false,
    cells = 0;
  for (let i = 0; i <= text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === undefined) throw Error("Unclosed quotation mark.");
      if (char === '"') {
        if (text[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else value += char;
    } else if (char === separator || char === "\n" || char === undefined) {
      if (!record.length && !value && !closed && char !== separator) continue;
      if (++cells > 50000 || record.length >= 64 || lines.length > 5000)
        throw Error("Use up to 5,000 rows, 64 columns and 50,000 cells.");
      record.push(value);
      value = "";
      closed = false;
      if (char !== separator) {
        if (lines.length && record.length !== lines[0].length)
          throw Error(
            "Column count differs in record " + (lines.length + 1) + ".",
          );
        lines.push(record);
        record = [];
      }
    } else if (closed) throw Error("Unexpected text after a closing quote.");
    else if (char === '"') {
      if (value) throw Error("Unexpected quotation mark in a field.");
      quoted = true;
    } else value += char;
    if (value.length > 8000) throw Error("One field exceeds 8,000 characters.");
  }
  if (lines.length < 2 || lines[0].length < 2)
    throw Error("Include a header and data with at least two columns.");
  return {
    headers: lines[0],
    rows: lines.slice(1).map((cells, i) => ({ record: i + 2, cells })),
  };
}

export function detectSeparator(text: string, name: string) {
  if (/\.tsv$/i.test(name)) return "\t";
  const candidates = [",", ";", "\t", "|"];
  let quoted = false;
  const counts = candidates.map(() => 0);
  for (const c of text.slice(0, 8001)) {
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    if (c === "\n") break;
    const i = candidates.indexOf(c);
    if (i >= 0) counts[i]++;
  }
  return candidates[counts.indexOf(Math.max(...counts))];
}

export function filterRecords(rows: DataRow[], query: string, column: number) {
  const needle = query.normalize("NFC").toLowerCase();
  if (!needle) return rows;
  const matches = (value: string) =>
    value.normalize("NFC").toLowerCase().includes(needle);
  return rows.filter((row) =>
    column < 0 ? row.cells.some(matches) : matches(row.cells[column]),
  );
}

export function projectTable(
  table: DataTable,
  selected: ReadonlySet<number>,
): DataTable {
  const pick = (fields: string[]) => fields.filter((_, i) => selected.has(i));
  return {
    headers: pick(table.headers),
    rows: table.rows.map(({ record, cells }) => ({
      record,
      cells: pick(cells),
    })),
  };
}

// Preserve values for JSON readers without embedding live directional or
// zero-width formatting in the exported text or the replacement draft.
export function tableJSON(headers: string[], rows: DataRow[]) {
  const text =
    '{"headers":' +
    JSON.stringify(headers) +
    ',"rows":[\n' +
    rows.map((row) => JSON.stringify(row)).join(",\n") +
    "\n]}";
  return text.replace(
    /[\x7f-\x9f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g,
    (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
  );
}
