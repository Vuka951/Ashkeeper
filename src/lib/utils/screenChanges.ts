import type { Box } from "./screenCapture";
import { pixels } from "./files";
import type { Picture } from "../types/chat";

type Bounds = { left: number; top: number; right: number; bottom: number };
export type ScreenChange = {
  count: number;
  box: Box;
  regions: Box[];
  first: () => Promise<HTMLCanvasElement>;
};
const tile = 32;
function expand(area: Bounds, other: Bounds) {
  area.left = Math.min(area.left, other.left);
  area.top = Math.min(area.top, other.top);
  area.right = Math.max(area.right, other.right);
  area.bottom = Math.max(area.bottom, other.bottom);
}
// Flood adjacent touched tiles. Empty end columns separate rows, so +/-1
// never wraps around. At most 4,096 tiles for a 2,048 px square frame.
function clusters(blocks: Map<number, Bounds>, stride: number) {
  const result: Bounds[] = [];
  for (const [first, area] of blocks) {
    const queue = [first];
    blocks.delete(first);
    while (queue.length) {
      const n = queue.pop()!;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const key = n + dy * stride + dx;
          const item = blocks.get(key);
          if (item) {
            expand(area, item);
            blocks.delete(key);
            queue.push(key);
          }
        }
    }
    if (result.length < 24) result.push(area);
    else expand(result[23], area);
  }
  return result.map(({ left, top, right, bottom }) => ({
    left,
    top,
    w: right - left + 1,
    h: bottom - top + 1,
  }));
}

type Frame = Pick<ImageData, "width" | "height" | "data">;
// A crop suggestion, never a proof that a desktop operation succeeded.
// Compare equal-size frames only, ignoring tiny codec/color fluctuations.
export function changedArea(a: Frame, b: Frame, regions?: Box[]) {
  const { width: w, height: h } = a;
  if (w !== b.width || h !== b.height)
    throw Error("Choose two screenshots with the same dimensions.");
  const stride = Math.ceil(w / tile) + 1;
  const blocks = regions ? new Map<number, Bounds>() : undefined;
  let left = w,
    top = h,
    right = -1,
    bottom = -1,
    count = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x);
      if (
        Math.abs(a.data[i] - b.data[i]) < 24 &&
        Math.abs(a.data[i + 1] - b.data[i + 1]) < 24 &&
        Math.abs(a.data[i + 2] - b.data[i + 2]) < 24 &&
        Math.abs(a.data[i + 3] - b.data[i + 3]) < 24
      )
        continue;
      if (blocks) {
        const key = Math.floor(y / tile) * stride + Math.floor(x / tile);
        const area = blocks.get(key);
        if (!area) blocks.set(key, { left: x, right: x, top: y, bottom: y });
        else {
          if (x < area.left) area.left = x;
          if (x > area.right) area.right = x;
          area.bottom = y;
        }
      }
      count++;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  if (!count) return;
  if (blocks && regions) regions.push(...clusters(blocks, stride));
  return {
    count,
    box: { left, top, w: right + 1 - left, h: bottom + 1 - top },
  };
}

async function decode(picture: Picture, chatId: string) {
  const img = new Image();
  img.src = "data:image/png;base64," + (await pixels(picture, chatId));
  await img.decode();
  if (img.naturalWidth > 2048 || img.naturalHeight > 2048)
    throw Error("Choose an image up to 2048 pixels.");
  const frame = document.createElement("canvas");
  frame.width = img.naturalWidth;
  frame.height = img.naturalHeight;
  frame.getContext("2d")!.drawImage(img, 0, 0);
  return frame;
}
function samples(frame: HTMLCanvasElement) {
  return frame.getContext("2d")!.getImageData(0, 0, frame.width, frame.height);
}
export async function reviewScreens(images: Picture[], chatId: string) {
  if (images.length === 1) return { frame: await decode(images[0], chatId) };
  if (images.length !== 2) throw Error("Choose one image or two screenshots.");
  // Pin the reviewed source bytes. Never reopen a possibly changed file
  // when the user asks to compare a particular region later.
  const source = { ...images[0], png: await pixels(images[0], chatId) };
  const first = await decode(source, chatId);
  const old = samples(first);
  first.width = first.height = 0;
  const frame = await decode(images[1], chatId);
  const regions: Box[] = [];
  const change = changedArea(old, samples(frame), regions);
  if (!change) throw Error("No substantial pixel changes found.");
  return {
    frame,
    change: { ...change, regions, first: () => decode(source, chatId) },
  };
}

// A repeated frame cannot provide new evidence in the selected area.
// Compare the whole region exactly before paying for two OCR calls.
export function samePixels(
  first: HTMLCanvasElement,
  second: HTMLCanvasElement,
  box: Box,
) {
  const a = first.getContext("2d")!,
    b = second.getContext("2d")!;
  for (let y = 0; y < box.h; y += 32) {
    const h = Math.min(box.h - y, 32);
    const p = a.getImageData(box.left, box.top + y, box.w, h).data;
    const q = b.getImageData(box.left, box.top + y, box.w, h).data;
    for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return false;
  }
  return true;
}
