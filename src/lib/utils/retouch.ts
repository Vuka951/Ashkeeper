export type XY = [number, number];
export function cropArea(start: XY, end: XY, width: number, height: number) {
  const [x, y] = start,
    [u, v] = end;
  const left = Math.max(0, Math.floor(Math.min(x, u))),
    top = Math.max(0, Math.floor(Math.min(y, v)));
  const w = Math.min(width, Math.ceil(Math.max(x, u))) - left,
    h = Math.min(height, Math.ceil(Math.max(y, v))) - top;
  if (w < 4 || h < 4) return;
  return { left, top, w, h };
}

// Canvas models require multiples of 64. Keep the engine input small and fit
// the result back to the original dimensions before compositing.
export function patchSize(width: number, height: number): XY {
  const scale = Math.min(1, 768 / Math.max(width, height));
  const fit = (n: number) => Math.max(256, Math.round((n * scale) / 64) * 64);
  return [fit(width), fit(height)];
}

export function sharpen(pixels: Uint8ClampedArray, w: number, h: number) {
  const before = pixels.slice(),
    row = w * 4;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * row + x * 4;
      if (before[i + 3] !== 255) continue;
      for (let j = i; j < i + 3; j++) {
        const average =
          (before[j - 4] + before[j + 4] + before[j - row] + before[j + row]) /
          4;
        pixels[j] += 0.55 * (before[j] - average);
      }
    }
}
