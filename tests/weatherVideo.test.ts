import { test, expect, vi, afterEach } from "vitest";
import { videoFormat, renderVideo } from "../src/lib/utils/weatherVideo";
afterEach(() => vi.unstubAllGlobals());
test("Video requires both capture and an encoder, and supports MP4-only webviews", () => {
  vi.stubGlobal("MediaRecorder", {
    isTypeSupported: (type: string) => type === "video/mp4",
  });
  vi.stubGlobal("HTMLCanvasElement", class {});
  expect(videoFormat()).toBeUndefined();
  vi.stubGlobal(
    "HTMLCanvasElement",
    class {
      captureStream() {}
    },
  );
  expect(videoFormat()).toEqual({ kind: "mp4", mimeType: "video/mp4" });
  vi.stubGlobal("MediaRecorder", { isTypeSupported: () => false });
  expect(videoFormat()).toBeUndefined();
});
test("A failed encoder releases its video stream and memory even when construction throws", async () => {
  const stop = vi.fn();
  class Screen {
    width = 320;
    height = 240;
    captureStream() {
      return { getTracks: () => [{ stop }] };
    }
    getContext() {
      return {};
    }
  }
  const screen = new Screen();
  vi.stubGlobal("HTMLCanvasElement", Screen);
  vi.stubGlobal("document", { createElement: () => screen });
  vi.stubGlobal(
    "MediaRecorder",
    class {
      static isTypeSupported() {
        return true;
      }
      constructor() {
        throw Error("No encoder");
      }
    },
  );
  await expect(
    renderVideo(
      screen as unknown as HTMLCanvasElement,
      "Snow",
      new AbortController().signal,
    ),
  ).rejects.toThrow("No encoder");
  expect(stop).toHaveBeenCalledOnce();
  expect(screen.width + screen.height).toBe(0);
});
test("An already-hidden window never captures a video stream", async () => {
  vi.stubGlobal("document", { hidden: true });
  await expect(
    renderVideo({} as HTMLCanvasElement, "Rain", new AbortController().signal),
  ).rejects.toThrow("visible");
});
test("Stopping while encoding transfer data aborts the reader and withholds output", async () => {
  const { animationData } = await import("../src/lib/utils/weatherVideo");
  const job = new AbortController();
  const abort = vi.fn();
  vi.stubGlobal(
    "FileReader",
    class {
      onabort?: () => void;
      abort() {
        abort();
        this.onabort?.();
      }
      readAsDataURL() {}
    },
  );
  const pending = animationData(new Blob(["pixels"]), job.signal);
  job.abort(new Error("Cancelled"));
  await expect(pending).rejects.toThrow("Cancelled");
  expect(abort).toHaveBeenCalledOnce();
});
