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

// Turn a disposable region into a white alpha mask. Compare every adjacent
// candidate to the original top-left sample, avoiding drift along gradients.
export function connectedColor(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance: number,
) {
  const n = width * height;
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    n > 2048 * 2048 ||
    data.length !== n * 4 ||
    ![0, 12, 32].includes(tolerance)
  )
    throw Error("Choose a smaller sample area.");
  const seen = new Uint8Array(n),
    stack = new Uint32Array(n);
  let count = 0,
    pending = 0;
  function add(i: number) {
    if (seen[i]) return;
    seen[i] = 1;
    const o = i * 4;
    if (Math.abs(data[o + 3] - data[3]) > tolerance) return;
    for (let c = 0; c < 3; c++)
      if (
        Math.abs(data[o + c] * data[o + 3] - data[c] * data[3]) >
        tolerance * 255
      )
        return;
    seen[i] = 2;
    stack[pending++] = i;
    count++;
  }
  add(0);
  while (pending) {
    const i = stack[--pending];
    if (i % width) add(i - 1);
    if (i % width < width - 1) add(i + 1);
    if (i >= width) add(i - width);
    if (i + width < n) add(i + width);
  }
  const pixels = new Uint32Array(data.buffer, data.byteOffset, n);
  for (let i = 0; i < n; i++) pixels[i] = seen[i] === 2 ? 0xffffffff : 0;
  return count;
}

// A reusable white mask only needs alpha. Read and restore short strips to
// avoid keeping another full RGBA canvas around while trying other edits.
export function snapshotMask(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas;
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 32) {
    const { data } = ctx.getImageData(0, y, width, Math.min(32, height - y));
    for (let i = 3, p = y * width; i < data.length; i += 4) mask[p++] = data[i];
  }
  return mask;
}
export function putMask(ctx: CanvasRenderingContext2D, mask: Uint8Array) {
  const { width, height } = ctx.canvas;
  if (mask.length !== width * height) throw Error("Mask dimensions changed.");
  const strip = ctx.createImageData(width, Math.min(32, height));
  strip.data.fill(255);
  for (let y = 0; y < height; y += 32) {
    const count = Math.min(32, height - y) * width;
    for (let i = 0; i < count; i++) strip.data[4 * i + 3] = mask[y * width + i];
    ctx.putImageData(strip, 0, y);
  }
}

export function editSeed(value: string) {
  if (!value.trim()) return crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
  if (!/^\d{1,10}$/.test(value.trim()) || Number(value) > 2147483647)
    throw Error("Enter an edit seed from 0 to 2147483647 or leave it empty.");
  return Number(value);
}

export function insertBounds(
  mask: Uint8Array,
  width: number,
  sourceWidth: number,
  sourceHeight: number,
  cover: boolean,
) {
  let left = width,
    top = mask.length,
    right = -1,
    bottom = -1;
  for (let i = 0; i < mask.length; i++)
    if (mask[i]) {
      const x = i % width,
        y = Math.floor(i / width);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = y;
    }
  if (right < left) throw Error("Select an area before placing an image.");
  const w = right - left + 1,
    h = bottom - top + 1;
  const scale = (cover ? Math.max : Math.min)(
    w / sourceWidth,
    h / sourceHeight,
  );
  return {
    left: left + (w - sourceWidth * scale) / 2,
    top: top + (h - sourceHeight * scale) / 2,
    w: sourceWidth * scale,
    h: sourceHeight * scale,
  };
}
