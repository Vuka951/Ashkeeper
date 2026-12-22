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

// Give the model surrounding context but spend its resolution on the edit.
export function patchBounds(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
) {
  let left = width,
    top = height,
    right = -1,
    bottom = -1;
  for (let i = 3; i < mask.length; i += 4) {
    if (!mask[i]) continue;
    const px = (i - 3) / 4,
      x = px % width,
      y = Math.floor(px / width);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  if (right < left) throw Error("Brush over an area first.");
  const side = Math.max(
    256,
    Math.ceil(1.5 * Math.max(right - left + 1, bottom - top + 1)),
  );
  const w = Math.min(side, width),
    h = Math.min(side, height);
  return {
    left: Math.max(
      0,
      Math.min(width - w, Math.floor((left + right + 1 - w) / 2)),
    ),
    top: Math.max(
      0,
      Math.min(height - h, Math.floor((top + bottom + 1 - h) / 2)),
    ),
    w,
    h,
  };
}
