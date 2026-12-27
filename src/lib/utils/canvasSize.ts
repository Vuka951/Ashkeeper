import type { Controls } from "../queries/useCanvas";

// Match dimensions() in native Canvas for previews, masks and chat renders.
export function canvasSize(xl: boolean, controls: Controls): [number, number] {
  if (controls.size) return controls.size;
  const [short, long] = xl ? [832, 1216] : [512, 768];
  if (controls.landscape) return [long, short];
  if (controls.portrait) return [short, long];
  return xl ? [1024, 1024] : [512, 512];
}

// A chat can contain cropped or imported artwork. Only exact engine-safe
// dimensions can be reused as a render target.
export function validCanvasSize(size: unknown): size is [number, number] {
  return (
    Array.isArray(size) &&
    size.length === 2 &&
    size.every(
      (n) => Number.isInteger(n) && n >= 256 && n <= 1536 && n % 64 === 0,
    ) &&
    size[0] * size[1] <= 1048576
  );
}
