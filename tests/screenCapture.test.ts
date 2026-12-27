import { test, expect, vi, afterEach } from "vitest";
import { oneFrame, captureSize } from "../src/lib/utils/screenCapture";
afterEach(() => vi.unstubAllGlobals());
test("Fit a single high-resolution screen within the image attachment budget", () => {
  expect(captureSize(3840, 2160)).toEqual([1400, 788]);
  expect(captureSize(300, 600, 144)).toEqual([72, 144]);
  expect(captureSize(300, 400)).toEqual([300, 400]);
  expect(() => captureSize(0, 0)).toThrow();
});
test("A user-picked screen always releases all tracks on success, error or cancellation", async () => {
  for (const mode of ["success", "error", "closed", "cancelled"]) {
    const controller = new AbortController();
    const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
    const getDisplayMedia = vi.fn(async () => {
      if (mode === "closed") controller.abort();
      return { getTracks: () => tracks };
    });
    vi.stubGlobal("navigator", { mediaDevices: { getDisplayMedia } });
    const frame = {} as HTMLCanvasElement;
    const read = vi.fn(async () => {
      if (mode === "error") throw Error("No screen");
      if (mode === "cancelled") controller.abort();
      return frame;
    });
    const result = oneFrame(controller.signal, read);
    if (mode === "success") expect(await result).toBe(frame);
    else await expect(result).rejects.toThrow();
    expect(read).toHaveBeenCalledTimes(mode === "closed" ? 0 : 1);
    expect(getDisplayMedia).toHaveBeenCalledWith({ video: true, audio: false });
    for (const track of tracks) expect(track.stop).toHaveBeenCalledOnce();
  }
});

import { screenBox, editFrame } from "../src/lib/utils/screenCapture";
test("Even thin and backwards drags round outward so a selected edge is never left exposed", () => {
  expect(screenBox(60, 40, 58.5, 50, -1, 39.8)).toEqual({
    left: 0,
    top: 39,
    w: 59,
    h: 1,
  });
  expect(screenBox(60, 40, 50, 5, 50.1, 10)).toEqual({
    left: 50,
    top: 5,
    w: 1,
    h: 5,
  });
  expect(screenBox(60, 40, 90, 90, 80, 80)).toBeUndefined();
});
test("Redacted and cropped exports start from fresh pixels and never mutate the original", () => {
  const ctx = { drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: "" };
  vi.stubGlobal("document", {
    createElement: () => ({ getContext: () => ctx }),
  });
  const source = { width: 70, height: 60 } as HTMLCanvasElement;
  const box = { left: 10, top: 14, w: 25, h: 23 };
  const redacted = editFrame(source, box, "redact");
  expect(redacted).not.toBe(source);
  expect(ctx.fillRect).toHaveBeenCalledWith(10, 14, 25, 23);
  expect(ctx.fillStyle).toBe("black");
  const cropped = editFrame(redacted, box, "crop");
  expect(cropped).toMatchObject({ width: 25, height: 23 });
  expect(ctx.drawImage).toHaveBeenLastCalledWith(redacted, -10, -14);
});
