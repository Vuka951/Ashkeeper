import type { DataRow } from "./dataTable";

// Fixed-point arithmetic keeps entered base-10 values exact, including
// identifiers past Number.MAX_SAFE_INTEGER. Other formats remain text.
const unit = 1000000000n;
export function decimal(cell: string) {
  const match = cell.trim().match(/^([+-]?)(\d{1,24})(?:\.(\d{1,9}))?$/);
  if (!match) return null;
  return (
    (match[1] === "-" ? -1n : 1n) *
    (BigInt(match[2]) * unit + BigInt((match[3] ?? "").padEnd(9, "0")))
  );
}
export function orderRecords(rows: DataRow[], column: number, order: string) {
  if (column < 0 || !order) return rows;
  const direction = order === "asc" ? 1 : -1;
  const values = rows.map((row) => {
    const text = row.cells[column].trim();
    return { row, text, number: decimal(text) };
  });
  const numeric = values.every((v) => !v.text || v.number !== null);
  const collator = new Intl.Collator(undefined, {
    sensitivity: "base",
    numeric: true,
  });
  return values
    .sort((a, b) => {
      if (!a.text || !b.text) return Number(!a.text) - Number(!b.text);
      if (numeric)
        return (
          direction *
          (a.number! < b.number! ? -1 : a.number! > b.number! ? 1 : 0)
        );
      return direction * collator.compare(a.text, b.text);
    })
    .map((v) => v.row);
}
