export type Edit = {
  start: number;
  end: number;
  fadeIn: number;
  fadeOut: number;
  level: number;
  normalise: boolean;
  loop: boolean;
};
function track(buffer: ArrayBuffer) {
  const v = new DataView(buffer);
  if (
    buffer.byteLength < 48 ||
    v.getUint16(22, true) !== 2 ||
    v.getUint16(34, true) !== 16 ||
    v.getUint32(36) !== 0x64617461
  )
    throw Error("Choose an original stereo Studio recording.");
  return { rate: v.getUint32(24, true), samples: new Int16Array(buffer, 44) };
}
export function mix(
  input: ArrayBuffer,
  edit: Edit,
  overlay?: ArrayBuffer,
  aiff = false,
) {
  const { rate, samples } = track(input);
  const layer = overlay ? track(overlay) : undefined;
  if (layer && layer.rate !== rate)
    throw Error("Choose recordings with matching sample rates.");
  const start = Math.max(0, Math.floor(edit.start * rate)),
    end = Math.min(Math.floor(edit.end * rate), samples.length / 2);
  const len = end - start;
  if (!(len >= rate * 0.05)) throw Error("Select at least 0.05 seconds.");
  const overlap = edit.loop
    ? Math.min(Math.floor(len / 4), Math.round(rate * 0.08))
    : 0;
  const frames = len - overlap;
  const size = frames * 4,
    header = aiff ? 54 : 44;
  const result = new ArrayBuffer(header + size),
    view = new DataView(result);
  function tag(i: number, t: string) {
    for (const c of t) view.setUint8(i++, c.charCodeAt(0));
  }
  if (aiff) {
    tag(0, "FORM");
    view.setUint32(4, size + 46);
    tag(8, "AIFFCOMM");
    view.setUint32(16, 18);
    view.setUint16(20, 2);
    view.setUint32(22, frames);
    view.setUint16(26, 16);
    const power = Math.floor(Math.log2(rate));
    view.setUint16(28, 16383 + power);
    view.setUint32(30, rate * 2 ** (31 - power));
    tag(38, "SSND");
    view.setUint32(42, size + 8);
  } else {
    new Uint8Array(result, 0, 44).set(new Uint8Array(input, 0, 44));
    view.setUint32(4, 36 + size, true);
    view.setUint32(40, size, true);
  }
  function sample(f: number, ch: number) {
    const index = (start + f) * 2 + ch;
    return (
      samples[index] +
      (layer
        ? (layer.samples[(2 * f + ch) % layer.samples.length] * edit.level) /
          100
        : 0)
    );
  }
  const values = new Float32Array(frames * 2);
  let peak = 0;
  for (let i = 0; i < frames; i++) {
    const fade = Math.min(
      1,
      edit.fadeIn ? i / (rate * edit.fadeIn) : 1,
      edit.fadeOut ? (frames - i - 1) / (rate * edit.fadeOut) : 1,
    );
    for (let ch = 0; ch < 2; ch++) {
      let v = sample(i + overlap, ch);
      if (overlap && i >= frames - overlap) {
        const j = i - (frames - overlap);
        v = v * (1 - j / overlap) + (sample(j, ch) * j) / overlap;
      }
      values[2 * i + ch] = v * fade;
      peak = Math.max(peak, Math.abs(v * fade));
    }
  }
  const scale = edit.normalise && peak > 0 ? 32112 / peak : 1;
  for (let i = 0; i < values.length; i++)
    view.setInt16(
      header + 2 * i,
      Math.round(Math.max(-32768, Math.min(32767, values[i] * scale))),
      !aiff,
    );
  return new Blob([result], { type: aiff ? "audio/aiff" : "audio/wav" });
}
