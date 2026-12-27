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

// Repair isolated light/dark dust while leaving lines and broad textures in
// place. Compare two opposing pairs to keep strong edges intact.
export function removeDust(pixels: Uint8ClampedArray, w: number, h: number) {
  const before = pixels.slice(),
    row = w * 4;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      if (
        before[i + 3] !== 255 ||
        before[i - row + 3] !== 255 ||
        before[i + row + 3] !== 255 ||
        before[i - 1] !== 255 ||
        before[i + 7] !== 255
      )
        continue;
      for (let j = i; j < i + 3; j++) {
        const n = before[j - row],
          s = before[j + row],
          e = before[j + 4],
          west = before[j - 4];
        const dark = Math.min(n, s, e, west),
          light = Math.max(n, s, e, west);
        if (
          light - dark > 52 ||
          (before[j] >= dark - 36 && before[j] <= light + 36)
        )
          continue;
        pixels[j] = (n + s + e + west) / 4;
      }
    }
}

export function blendSelection(
  pixels: Uint8ClampedArray,
  original: Uint8ClampedArray,
  mask: Uint8ClampedArray,
) {
  for (let i = 0; i < mask.length; i += 4) {
    const alpha = mask[i + 3] / 255;
    for (let j = i; j < i + 3; j++)
      pixels[j] = original[j] + (pixels[j] - original[j]) * alpha;
  }
}

// Two passes of a capped distance transform need one byte per pixel.
// Feathering always stays inside the mask. Only an explicit grow reveals
// new pixels. Edges against the image boundary need no transition.
export function refineMask(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  mode: "grow" | "feather" | "shrink",
) {
  const limit = mode === "feather" ? 5 : 3;
  const distance = new Uint8Array(width * height);
  for (let i = 0; i < distance.length; i++) {
    const inside = pixels[i * 4 + 3] > 0;
    if (inside === (mode === "grow")) continue;
    distance[i] = Math.min(
      limit,
      i % width ? distance[i - 1] + 1 : limit,
      i >= width ? distance[i - width] + 1 : limit,
    );
  }
  for (let i = distance.length - 1; i >= 0; i--) {
    const d = (distance[i] = Math.min(
      distance[i],
      (i + 1) % width ? distance[i + 1] + 1 : limit,
      i + width < distance.length ? distance[i + width] + 1 : limit,
    ));
    const j = i * 4;
    if (mode === "grow") {
      if (d < limit && pixels[j + 3] !== 255) pixels.fill(255, j, j + 4);
    } else if (mode === "shrink") {
      if (d < limit) pixels[j + 3] = 0;
    } else pixels[j + 3] *= d / limit;
  }
}
