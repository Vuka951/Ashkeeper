import {
  fps,
  loopMs,
  paintWeather,
  videoSize,
  type Weather,
  type WeatherOptions,
} from "./weatherAnimation";

export function videoFormat() {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof MediaRecorder.isTypeSupported !== "function" ||
    typeof HTMLCanvasElement.prototype.captureStream !== "function"
  )
    return;
  for (const [kind, mimeType] of [
    ["webm", "video/webm;codecs=vp8"],
    ["mp4", "video/mp4"],
  ] as const) {
    if (MediaRecorder.isTypeSupported(mimeType)) return { kind, mimeType };
  }
}

// Only the generated canvas is recorded. Do not request device access or
// keep decoded frames. An interrupted recording never opens a save dialog.
export async function renderVideo(
  image: HTMLCanvasElement,
  effect: Weather,
  signal: AbortSignal,
  options?: WeatherOptions,
) {
  signal.throwIfAborted();
  if (document.hidden) throw Error("Keep Ashkeeper visible during export.");
  const format = videoFormat();
  if (!format) throw Error("This device cannot encode video.");
  const output = document.createElement("canvas");
  [output.width, output.height] = videoSize(image.width, image.height);
  const paint = paintWeather(output, image, effect, options);
  const stream = output.captureStream(fps);
  try {
    const recorder = new MediaRecorder(stream, {
      mimeType: format.mimeType,
      videoBitsPerSecond: 2400000,
    });
    const chunks: Blob[] = [];
    let bytes = 0;
    let complete = false;
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(
        () => finish(Error("The video encoder stopped responding.")),
        12000,
      );
      let interval: number | undefined;
      const cancel = () => finish(signal.reason);
      const hidden = () => {
        if (document.hidden)
          finish(Error("Keep Ashkeeper visible during export."));
      };
      function finish(error?: unknown) {
        clearInterval(interval);
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        document.removeEventListener("visibilitychange", hidden);
        recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
        if (error) reject(error);
        else resolve();
        if (recorder.state !== "inactive") recorder.stop();
      }
      signal.addEventListener("abort", cancel, { once: true });
      document.addEventListener("visibilitychange", hidden);
      recorder.ondataavailable = (e) => {
        bytes += e.data.size;
        if (bytes > 8_000_000)
          finish(Error("Video exceeded the export limit."));
        else if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = () =>
        finish(
          !complete || !bytes
            ? Error("The encoder did not finish the clip.")
            : undefined,
        );
      recorder.onerror = () => finish(Error("Video encoding failed."));
      try {
        recorder.start();
        const start = performance.now();
        paint(0);
        interval = window.setInterval(() => {
          try {
            const elapsed = performance.now() - start;
            if (elapsed >= loopMs) {
              clearInterval(interval);
              complete = true;
              recorder.stop();
            } else paint(elapsed);
          } catch (error) {
            finish(error);
          }
        }, 1000 / fps);
      } catch (error) {
        finish(error);
      }
    });
    signal.throwIfAborted();
    const data = await animationData(
      new Blob(chunks, { type: format.mimeType }),
      signal,
    );
    signal.throwIfAborted();
    return { kind: format.kind, data };
  } finally {
    for (const track of stream.getTracks()) track.stop();
    output.width = output.height = 0;
  }
}

// Both encoders can be cancelled during the final IPC conversion.
export async function animationData(blob: Blob, signal: AbortSignal) {
  signal.throwIfAborted();
  const reader = new FileReader();
  const cancel = () => reader.abort();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const data = await new Promise<string>((resolve, reject) => {
      reader.onabort = () => reject(signal.reason);
      reader.onerror = () => reject(Error("Could not read the animation."));
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.readAsDataURL(blob);
    });
    signal.throwIfAborted();
    if (!data) throw Error("No animation data.");
    return data;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}
