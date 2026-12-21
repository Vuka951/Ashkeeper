export type Track = {
  id: number;
  start: number;
  offset: number;
  length: number;
  gain: number;
  pan: number;
  fadeIn: number;
  fadeOut: number;
  speed: number;
  pitch: number;
  repeat: number;
  muted: boolean;
};
export const clip = (id: number, seconds: number): Track => ({
  id,
  start: 0,
  offset: 0,
  length: seconds,
  gain: 80,
  pan: 0,
  fadeIn: 0,
  fadeOut: 0,
  speed: 1,
  pitch: 0,
  repeat: 1,
  muted: false,
});
export const duration = (t: Track) => (t.length * t.repeat) / t.speed;
export const span = (tracks: Track[]) =>
  Math.max(0, ...tracks.map((t) => t.start + duration(t)));
const rate = 44100;
export function stereo(data: Float32Array) {
  const n = data.length * 2,
    out = new ArrayBuffer(44 + n),
    v = new DataView(out);
  const mark = (at: number, s: string) => {
    for (const c of s) v.setUint8(at++, c.charCodeAt(0));
  };
  mark(0, "RIFF");
  v.setUint32(4, 36 + n, true);
  mark(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  mark(36, "data");
  v.setUint32(40, n, true);
  let peak = 1;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  for (let i = 0; i < data.length; i++)
    v.setInt16(44 + 2 * i, Math.round((32767 * data[i]) / peak), true);
  return new Blob([out], { type: "audio/wav" });
}
// Overlap short grains to change pitch without changing the timeline duration.
export async function renderTracks(
  tracks: Track[],
  read: (id: number) => Promise<ArrayBuffer>,
) {
  const seconds = span(tracks);
  if (
    !Number.isFinite(seconds) ||
    seconds <= 0 ||
    seconds > 360 ||
    tracks.length > 16 ||
    tracks.every((t) => t.muted)
  )
    throw Error(
      "Use up to 16 tracks and six minutes, with at least one audible clip.",
    );
  const out = new Float32Array(Math.ceil(seconds * rate) * 2);
  for (const t of tracks) {
    if (t.muted) continue;
    const buffer = await read(t.id),
      v = new DataView(buffer);
    if (
      v.getUint16(22, true) !== 2 ||
      v.getUint32(24, true) !== rate ||
      v.getUint16(34, true) !== 16 ||
      v.getUint32(36) !== 0x64617461
    )
      throw Error("Use an original stereo Studio take.");
    const src = new Int16Array(buffer, 44),
      from = Math.round(rate * t.offset),
      length = Math.round(rate * t.length),
      at = Math.round(rate * t.start),
      frames = Math.round(duration(t) * rate);
    if (!(
      from >= 0 &&
      length > 0 &&
      from + length <= src.length / 2 + 1 &&
      t.speed >= 0.25 &&
      t.speed <= 4 &&
      t.start >= 0 &&
      t.repeat >= 1 &&
      t.repeat <= 16 &&
      Math.abs(t.pitch) <= 24 &&
      t.gain >= 0 &&
      t.gain <= 200 &&
      Math.abs(t.pan) <= 100
    ))
      throw Error("Check clip timing and track levels.");
    const pitch = 2 ** (t.pitch / 12),
      grain = 2048;
    function sample(f: number, ch: number) {
      const pos = ((f % length) + length) % length,
        i = Math.floor(pos),
        p = pos - i;
      return (
        ((src[2 * (from + i) + ch] ?? 0) * (1 - p) +
          (src[2 * (from + ((i + 1) % length)) + ch] ?? 0) * p) /
        32768
      );
    }
    for (let i = 0; i < frames; i++) {
      const fade = Math.min(
        1,
        t.fadeIn > 0 ? i / (rate * t.fadeIn) : 1,
        t.fadeOut > 0 ? (frames - i - 1) / (rate * t.fadeOut) : 1,
      );
      const pos = i * t.speed,
        phase = i % grain,
        weight = 0.5 - 0.5 * Math.cos((2 * Math.PI * phase) / grain);
      for (let ch = 0; ch < 2; ch++) {
        const a = sample(pos + phase * (pitch - t.speed), ch);
        const b =
          pitch === t.speed
            ? a
            : sample(
                pos +
                  (phase - (grain / 2) * Math.sign(phase - grain / 2)) *
                    (pitch - t.speed),
                ch,
              );
        out[2 * (at + i) + ch] +=
          (((a * weight + b * (1 - weight)) * fade * t.gain) / 100) *
          (1 - Math.max(0, ((ch ? -1 : 1) * t.pan) / 100));
      }
    }
  }
  return stereo(out);
}
