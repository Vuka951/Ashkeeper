import type { Box } from "./screenCapture";

// Limit readback to a narrow strip at a time even for a full-frame blackout.
export function checkBlackout(
  ctx: Pick<CanvasRenderingContext2D, "getImageData">,
  box: Box,
) {
  if (box.w < 1 || box.h < 1) return false;
  for (let y = 0; y < box.h; y += 32) {
    const rows = Math.min(32, box.h - y);
    const { data } = ctx.getImageData(box.left, box.top + y, box.w, rows);
    if (data.length !== 4 * box.w * rows) return false;
    for (let i = 0; i < data.length; i += 4)
      if (data[i] || data[i + 1] || data[i + 2] || data[i + 3] !== 255)
        return false;
  }
  return true;
}
