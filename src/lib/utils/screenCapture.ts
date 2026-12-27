import type { Picture } from "../types/chat";

export function captureSize(
  width: number,
  height: number,
  limit = 1400,
): [number, number] {
  if (![width, height].every((n) => Number.isSafeInteger(n) && n > 0))
    throw Error("No screen pixels available.");
  const scale = Math.min(1, limit / Math.max(width, height));
  return [
    Math.max(1, Math.round(width * scale)),
    Math.max(1, Math.round(height * scale)),
  ];
}

// Always release every track, including a late picker result after the
// originating chat closed. Neither the stream nor a permission is retained.
export async function oneFrame(
  signal: AbortSignal,
  read: (
    stream: MediaStream,
    signal: AbortSignal,
  ) => Promise<HTMLCanvasElement> = snapshot,
) {
  signal.throwIfAborted();
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: false,
  });
  try {
    signal.throwIfAborted();
    const frame = await read(stream, signal);
    signal.throwIfAborted();
    return frame;
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}

async function snapshot(stream: MediaStream, signal: AbortSignal) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(
        () => finish(Error("No frame received. Try pasting a screenshot.")),
        5000,
      );
      const cancel = () => finish(signal.reason);
      function finish(error?: unknown) {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        if (error) reject(error);
        else resolve();
      }
      signal.addEventListener("abort", cancel, { once: true });
      video.play().then(() => finish(), finish);
    });
    signal.throwIfAborted();
    const frame = document.createElement("canvas");
    [frame.width, frame.height] = captureSize(
      video.videoWidth,
      video.videoHeight,
    );
    frame.getContext("2d")!.drawImage(video, 0, 0, frame.width, frame.height);
    return frame;
  } finally {
    video.pause();
    video.srcObject = null;
  }
}

export function screenPicture(frame: HTMLCanvasElement): Picture {
  const thumb = document.createElement("canvas");
  [thumb.width, thumb.height] = captureSize(frame.width, frame.height, 144);
  thumb.getContext("2d")!.drawImage(frame, 0, 0, thumb.width, thumb.height);
  return {
    id: crypto.randomUUID(),
    name: "Screenshot.png",
    thumb: thumb.toDataURL(),
    png: frame.toDataURL().split(",")[1],
  };
}

export type Box = { left: number; top: number; w: number; h: number };
export function screenBox(
  width: number,
  height: number,
  x: number,
  y: number,
  u: number,
  v: number,
): Box | undefined {
  const left = Math.max(0, Math.floor(Math.min(x, u))),
    top = Math.max(0, Math.floor(Math.min(y, v)));
  const w = Math.min(width, Math.ceil(Math.max(x, u))) - left,
    h = Math.min(height, Math.ceil(Math.max(y, v))) - top;
  if (w > 0 && h > 0) return { left, top, w, h };
}

// Bake the edit into fresh pixels. Never reuse original metadata or previews.
export function editFrame(
  frame: HTMLCanvasElement,
  box: Box,
  mode: "crop" | "redact",
) {
  const next = document.createElement("canvas");
  next.width = mode === "crop" ? box.w : frame.width;
  next.height = mode === "crop" ? box.h : frame.height;
  const ctx = next.getContext("2d")!;
  if (mode === "crop") ctx.drawImage(frame, -box.left, -box.top);
  else {
    ctx.drawImage(frame, 0, 0);
    ctx.fillStyle = "black";
    ctx.fillRect(box.left, box.top, box.w, box.h);
  }
  return next;
}
