import type { Box } from "./screenCapture";

export function exactArea(
  coords: string[],
  width: number,
  height: number,
): Box | undefined {
  if (coords.length !== 4 || !coords.every((value) => /^\d{1,5}$/.test(value)))
    return;
  const [left, top, w, h] = coords.map(Number);
  if (w && h && left + w <= width && top + h <= height)
    return { left, top, w, h };
}
