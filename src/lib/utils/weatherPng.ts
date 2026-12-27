import { animationData } from "./weatherVideo";
import { zlibSync } from "fflate";
import { captureSize } from "./screenCapture";
import {
  paintWeather,
  loopMs,
  type Weather,
  type WeatherOptions,
} from "./weatherAnimation";

const side = 288,
  rate = 8,
  total = (loopMs * rate) / 1000;
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  let crc = i;
  for (let bit = 0; bit < 8; bit++)
    crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc;
});
function words(...values: number[]) {
  const data = new Uint8Array(values.length * 4);
  const view = new DataView(data.buffer);
  values.forEach((value, i) => view.setUint32(i * 4, value));
  return data;
}
function chunk(name: string, ...parts: Uint8Array[]) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const data = new Uint8Array(size + 12);
  const view = new DataView(data.buffer);
  view.setUint32(0, size);
  data.set(new TextEncoder().encode(name), 4);
  let offset = 8;
  for (const part of parts) {
    data.set(part, offset);
    offset += part.length;
  }
  let crc = 0xffffffff;
  for (let i = 4; i < offset; i++)
    crc = table[(crc ^ data[i]) & 255] ^ (crc >>> 8);
  view.setUint32(offset, ~crc);
  return data;
}

// PNG RGBA8, full-frame source replacement. The first frame doubles as
// the static fallback for PNG readers without animation support.
export async function encodeLoop(
  width: number,
  height: number,
  render: (ms: number) => Uint8ClampedArray,
  signal: AbortSignal,
) {
  if (
    ![width, height].every((n) => Number.isSafeInteger(n) && n > 0 && n <= side)
  )
    throw Error("Invalid loop dimensions.");
  signal.throwIfAborted();
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", words(width, height), new Uint8Array([8, 6, 0, 0, 0])),
    chunk("acTL", words(total, 0)),
  ];
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  let sequence = 0;
  for (let frame = 0; frame < total; frame++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    signal.throwIfAborted();
    const rgba = render((frame * 1000) / rate);
    if (rgba.length !== stride * height)
      throw Error("Incomplete animation frame.");
    // PNG Sub filtering compresses a smooth background without retaining
    // any earlier uncompressed frame.
    for (let y = 0; y < height; y++) {
      const start = y * stride;
      raw[start + y] = 1;
      for (let i = 0; i < stride; i++)
        raw[start + y + 1 + i] =
          rgba[start + i] - (i < 4 ? 0 : rgba[start + i - 4]);
    }
    const data = zlibSync(raw, { level: 1 });
    parts.push(
      chunk(
        "fcTL",
        words(sequence++, width, height, 0, 0),
        new Uint8Array([0, 1, 0, rate, 0, 0]),
      ),
    );
    parts.push(
      frame === 0
        ? chunk("IDAT", data)
        : chunk("fdAT", words(sequence++), data),
    );
  }
  parts.push(chunk("IEND"));
  signal.throwIfAborted();
  return new Blob(parts, { type: "image/png" });
}

export async function renderAnimatedPNG(
  image: HTMLCanvasElement,
  effect: Weather,
  signal: AbortSignal,
  options: WeatherOptions,
) {
  const output = document.createElement("canvas");
  [output.width, output.height] = captureSize(image.width, image.height, side);
  try {
    const ctx = output.getContext("2d", { willReadFrequently: true })!;
    const paint = paintWeather(output, image, effect, options);
    const blob = await encodeLoop(
      output.width,
      output.height,
      (ms) => {
        paint(ms);
        return ctx.getImageData(0, 0, output.width, output.height).data;
      },
      signal,
    );
    signal.throwIfAborted();
    const data = await animationData(blob, signal);
    return { kind: "png", data };
  } finally {
    output.width = output.height = 0;
  }
}
