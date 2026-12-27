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

export function formatValue(value: bigint) {
  const digits = (value < 0n ? -value : value).toString().padStart(10, "0");
  const fraction = digits.slice(-9).replace(/0+$/, "");
  return (
    (value < 0n ? "-" : "") +
    digits.slice(0, -9) +
    (fraction ? "." + fraction : "")
  );
}

export function profileColumn(rows: DataRow[], column: number) {
  const cells = rows.map((row) => row.cells[column].trim());
  const values = cells.map(decimal).filter((v) => v !== null);
  const sum = values.reduce((a, b) => a + b, 0n);
  const count = BigInt(values.length);
  const mean = count
    ? (sum + (sum < 0n ? -1n : 1n) * (count / 2n)) / count
    : 0n;
  return {
    blank: cells.filter((c) => !c).length,
    distinct: new Set(cells.filter(Boolean)).size,
    numbers: values.length,
    total: formatValue(sum),
    mean: formatValue(mean),
    rounded: !!count && !!(sum % count),
    low: values.length
      ? formatValue(values.reduce((a, b) => (a < b ? a : b)))
      : "",
    high: values.length
      ? formatValue(values.reduce((a, b) => (a > b ? a : b)))
      : "",
  };
}

export function frequencies(rows: DataRow[], column: number) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = row.cells[column].trim();
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export function inspectColumn(rows: DataRow[], column: number, mode: string) {
  if (column < 0 || !mode) return rows;
  const counts = mode === "repeat" ? frequencies(rows, column) : null;
  return rows.filter((row) => {
    const key = row.cells[column].trim();
    if (counts) return (counts.get(key) ?? 0) > 1;
    if (mode === "blank") return !key;
    if (mode === "text") return !!key && decimal(key) === null;
    return decimal(key) !== null;
  });
}

export function commonValues(rows: DataRow[], column: number) {
  return [...frequencies(rows, column)].sort((a, b) => b[1] - a[1]).slice(0, 8);
}
export function between(
  rows: DataRow[],
  column: number,
  minimum: string,
  maximum: string,
) {
  if (column < 0 || (!minimum && !maximum)) return { matches: rows };
  const lo = decimal(minimum),
    hi = decimal(maximum);
  if ((minimum && lo === null) || (maximum && hi === null))
    return {
      matches: [],
      error: "Use plain decimals with up to 24 whole and 9 fractional digits.",
    };
  if (lo !== null && hi !== null && lo > hi)
    return { matches: [], error: "Minimum exceeds maximum." };
  return {
    matches: rows.filter((row) => {
      const n = decimal(row.cells[column]);
      return n !== null && (lo === null || n >= lo) && (hi === null || n <= hi);
    }),
  };
}
