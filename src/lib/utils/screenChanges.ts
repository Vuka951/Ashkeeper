import { pixels } from "./files";
import type { Picture } from "../types/chat";

type Frame = Pick<ImageData, "width" | "height" | "data">;
// A crop suggestion, never a proof that a desktop operation succeeded.
// Compare equal-size frames only, ignoring tiny codec/color fluctuations.
export function changedArea(a: Frame, b: Frame) {
  const { width: w, height: h } = a;
  if (w !== b.width || h !== b.height)
    throw Error("Choose two screenshots with the same dimensions.");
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
      count++;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  if (!count) return;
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
  const first = await decode(images[0], chatId);
  const old = samples(first);
  first.width = first.height = 0;
  const frame = await decode(images[1], chatId);
  const change = changedArea(old, samples(frame));
  if (!change) throw Error("No substantial pixel changes found.");
  return { frame, change };
}
