export type Edit = {
  start: number;
  end: number;
  fadeIn: number;
  fadeOut: number;
  level: number;
  normalise: boolean;
  loop: boolean;
  duck?: boolean;
};
function track(buffer: ArrayBuffer) {
  const v = new DataView(buffer);
  if (
    buffer.byteLength < 48 ||
    buffer.byteLength % 4 ||
    !v.getUint32(24, true) ||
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
  // Duck the bed under the added voice/effect with linked stereo gain.
  // Compute the envelope after the loop crossfade so the layer and base
  // follow the same timeline, including the last few frames.
  const attack = 1 - Math.exp(-1 / (0.008 * rate));
  const release = 1 - Math.exp(-1 / (0.22 * rate));
  const gain = edit.level / 100;
  let reduction = 0;
  function channel(data: Int16Array, i: number, ch: number, offset = 0) {
    const sample = data[((offset + i + overlap) * 2 + ch) % data.length];
    if (!overlap || i < frames - overlap) return sample;
    const j = i - (frames - overlap);
    return (
      sample * (1 - j / overlap) +
      data[((offset + j) * 2 + ch) % data.length] * (j / overlap)
    );
  }
  function write(i: number, value: number) {
    view.setInt16(
      header + 2 * i,
      Math.round(Math.max(-32768, Math.min(32767, value))),
      !aiff,
    );
  }
  // An unnormalised export needs only the destination PCM, even for long takes.
  const values = edit.normalise ? new Float32Array(frames * 2) : null;
  let peak = 0;
  // Prime the envelope from the tail for a smooth wrap, even on short loops.
  const preRoll = edit.duck && layer && overlap ? Math.ceil(rate) : 0;
  for (let frame = -preRoll; frame < frames; frame++) {
    const i = frame < 0 ? ((frame % frames) + frames) % frames : frame;
    const left = layer ? channel(layer.samples, i, 0) * gain : 0;
    const right = layer ? channel(layer.samples, i, 1) * gain : 0;
    if (edit.duck && layer) {
      const amplitude = Math.max(Math.abs(left), Math.abs(right)) / 32768;
      const target = Math.min(0.75, Math.max(0, (amplitude - 0.01) * 6));
      reduction +=
        (target - reduction) * (target > reduction ? attack : release);
    }
    if (frame < 0) continue;
    const fade = Math.min(
      1,
      edit.fadeIn ? i / (rate * edit.fadeIn) : 1,
      edit.fadeOut ? (frames - i - 1) / (rate * edit.fadeOut) : 1,
    );
    for (let ch = 0; ch < 2; ch++) {
      const value =
        (channel(samples, i, ch, start) * (1 - reduction) +
          (ch ? right : left)) *
        fade;
      if (values) {
        values[2 * i + ch] = value;
        peak = Math.max(peak, Math.abs(value));
      } else write(2 * i + ch, value);
    }
  }
  if (values) {
    const scale = peak > 0 ? 32112 / peak : 1;
    for (let i = 0; i < values.length; i++) write(i, values[i] * scale);
  }
  return new Blob([result], { type: aiff ? "audio/aiff" : "audio/wav" });
}
