import type { Controls } from "../queries/useCanvas";

// Match dimensions() in native Canvas for previews, masks and chat renders.
export function canvasSize(xl: boolean, controls: Controls): [number, number] {
  if (controls.size) return controls.size;
  const [short, long] = xl ? [832, 1216] : [512, 768];
  if (controls.landscape) return [long, short];
  if (controls.portrait) return [short, long];
  return xl ? [1024, 1024] : [512, 512];
}
