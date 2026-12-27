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
