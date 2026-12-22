export type Box = { left: number; top: number; width: number; height: number };
export function fitPanel(
  box: Box,
  viewportWidth: number,
  viewportHeight: number,
): Box {
  const cap = (n: number, min: number, max: number) =>
    Math.min(max, Math.max(min, n));
  const width = cap(box.width, 430, viewportWidth - 16),
    height = cap(box.height, 300, viewportHeight - 16);
  return {
    width,
    height,
    left: cap(box.left, 8, viewportWidth - width - 8),
    top: cap(box.top, 8, viewportHeight - height - 8),
  };
}
export function shiftPanel(
  box: Box,
  resize: boolean,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  return fitPanel(
    resize
      ? {
          ...box,
          width: Math.min(box.width + x, width - box.left - 8),
          height: Math.min(box.height + y, height - box.top - 8),
        }
      : { ...box, left: box.left + x, top: box.top + y },
    width,
    height,
  );
}
