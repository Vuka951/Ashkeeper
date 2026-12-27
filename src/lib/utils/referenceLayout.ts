type Panel = { x: number; y: number; w: number; h: number };
// Fit up to four sources in request order. Boundaries are rounded rather
// than widths, so thirds share edges even on small, odd-sized canvases.
export function referenceLayout(
  width: number,
  height: number,
  count: number,
  request: string,
): Panel[] {
  if (!Number.isInteger(count) || count < 1 || count > 4)
    throw Error("Choose one to four pictures.");
  const row =
    /\b(side[- ]by[- ]side|left to right|triptych|single row|in a row|horizontal strip)\b/i.test(
      request,
    );
  const column =
    /\b(stacked|top to bottom|one above (?:the )?other|single column|vertical strip)\b/i.test(
      request,
    );
  const grid = /\b(grid|two rows|2\s*[x×]\s*2)\b/i.test(request);
  const columns =
    row && !column
      ? count
      : column && !row
        ? 1
        : grid
          ? 2
          : count === 2 && height > width
            ? 1
            : count === 3 && width >= height * 1.4
              ? 3
              : 2;
  const rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, i) => {
    const line = Math.floor(i / columns),
      slot = i % columns;
    const perLine = Math.min(columns, count - line * columns);
    const x = Math.round((width * slot) / perLine),
      y = Math.round((height * line) / rows);
    return {
      x,
      y,
      w: Math.round((width * (slot + 1)) / perLine) - x,
      h: Math.round((height * (line + 1)) / rows) - y,
    };
  });
}
