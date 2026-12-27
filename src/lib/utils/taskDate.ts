// Store civil dates, never UTC midnights. Local midnight can be skipped
// during a timezone change, so do calendar arithmetic at local noon.
function digits(n: number) {
  return String(n).padStart(2, "0");
}
export function localDay(now = new Date(), days = 0) {
  const d = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + days,
    12,
  );
  return [
    String(d.getFullYear()).padStart(4, "0"),
    digits(d.getMonth() + 1),
    digits(d.getDate()),
  ].join("-");
}
export function validDay(value: unknown): boolean {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value))
    return false;
  const [year, month, day] = value.split("-").map(Number);
  return (
    new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) ===
    value
  );
}
