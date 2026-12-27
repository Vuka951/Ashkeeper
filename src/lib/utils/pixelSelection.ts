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
