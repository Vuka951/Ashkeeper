export type Track = {
  id: number;
  start: number;
  offset: number;
  length: number;
  gain: number;
  endGain?: number;
  pan: number;
  fadeIn: number;
  fadeOut: number;
  speed: number;
  pitch: number;
  repeat: number;
  occasional?: boolean;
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

export function splitClip(track: Track, seconds: number) {
  const offset = seconds * track.speed;
  if (track.repeat !== 1 || !(offset > 0 && offset < track.length))
    throw Error("Split inside a single clip.");
  const midpoint =
    track.gain +
    (((track.endGain ?? track.gain) - track.gain) * offset) / track.length;
  return [
    {
      ...track,
      length: offset,
      fadeOut: 0,
      endGain: track.endGain === undefined ? undefined : midpoint,
    },
    {
      ...track,
      start: track.start + seconds,
      offset: track.offset + offset,
      length: track.length - offset,
      fadeIn: 0,
      gain: midpoint,
    },
  ];
}

// Short-time energy rises, then normalized autocorrelation of the onset curve.
export function detectBeat(buffer: ArrayBuffer) {
  const v = new DataView(buffer);
  if (
    buffer.byteLength < 44 ||
    v.getUint16(22, true) !== 2 ||
    v.getUint32(24, true) !== rate ||
    v.getUint16(34, true) !== 16 ||
    v.getUint32(36) !== 0x64617461
  )
    return;
  const pcm = new Int16Array(buffer, 44),
    onset: number[] = [];
  let last = 0;
  for (let i = 0; i + 882 <= Math.min(pcm.length, rate * 2 * 45); i += 882) {
    let energy = 0;
    for (let j = i; j < i + 882; j += 6)
      energy += Math.abs(pcm[j]) + Math.abs(pcm[j + 1]);
    onset.push(Math.max(0, energy - last));
    last = energy;
  }
  if (onset.length < 200) return;
  let best = 0.28,
    lag = 0;
  for (let k = 30; k <= Math.min(100, onset.length / 3); k++) {
    let sum = 0,
      a = 0,
      b = 0;
    for (let i = k; i < onset.length; i++) {
      const x = onset[i],
        y = onset[i - k];
      a += x * x;
      b += y * y;
      sum += x * y;
    }
    const score = sum / Math.sqrt(a * b);
    if (score > best + 0.01) {
      best = score;
      lag = k;
    }
  }
  if (!lag) return;
  const pulse = Array(lag).fill(0);
  onset.forEach((v, i) => (pulse[i % lag] += v));
  return {
    tempo: Math.round(6000 / lag),
    period: lag / 100,
    phase: pulse.indexOf(Math.max(...pulse)) / 100,
  };
}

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
export type Master = {
  normalize?: boolean;
  compress?: boolean;
  echo?: number;
  room?: number;
  bass?: number;
  treble?: number;
  gate?: number;
};
export function processMaster(out: Float32Array, fx: Master) {
  const level = (v = 0) =>
    Number.isFinite(v) ? Math.max(-1, Math.min(1, v / 100)) : 0;
  const echo = level(fx.echo),
    room = level(fx.room),
    bass = level(fx.bass),
    treble = level(fx.treble),
    gate = level(fx.gate) * 0.05;
  let peak = 0;
  for (let channel = 0; channel < 2; channel++) {
    let low = 0,
      mid = 0,
      env = 0;
    for (let i = channel; i < out.length; i += 2) {
      let v = out[i];
      env = Math.max(Math.abs(v), env * 0.9995);
      if (gate > 0) v *= Math.min(1, env / gate);
      low += 0.022 * (v - low);
      mid += 0.45 * (v - mid);
      v += low * bass + (v - mid) * treble;
      if (echo && i >= 26460) v += out[i - 26460] * echo * 0.7;
      if (room)
        v +=
          room *
          ((out[i - 1714] ?? 0) * 0.26 +
            (out[i - 4006] ?? 0) * 0.23 +
            (out[i - 7438] ?? 0) * 0.18);
      if (fx.compress) v = Math.tanh(1.7 * v);
      out[i] = v;
      peak = Math.max(peak, Math.abs(v));
    }
  }
  if (fx.normalize && peak > 1e-5)
    for (let i = 0; i < out.length; i++) out[i] *= 0.96 / peak;
  return out;
}
export async function renderTracks(
  tracks: Track[],
  read: (id: number) => Promise<ArrayBuffer>,
  fx: Master = {},
  previewFrom?: number,
) {
  const start = previewFrom ?? 0;
  const seconds =
    previewFrom === undefined
      ? span(tracks)
      : Math.min(30, span(tracks) - start);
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
      at = Math.round(rate * (t.start - start)),
      frames = Math.round(duration(t) * rate);
    if (!(
      from >= 0 &&
      length > 0 &&
      from + length <= src.length / 2 + 1 &&
      t.speed >= 0.25 &&
      t.speed <= 4 &&
      t.start >= 0 &&
      t.repeat >= 1 &&
      t.repeat <= 256 &&
      Number.isInteger(t.repeat) &&
      (t.endGain === undefined || (t.endGain >= 0 && t.endGain <= 200)) &&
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
    const delta = ((t.endGain ?? t.gain) - t.gain) / Math.max(1, frames - 1);
    for (
      let i = Math.max(0, -at);
      i < Math.min(frames, out.length / 2 - at);
      i++
    ) {
      const fade = Math.min(
        1,
        t.fadeIn > 0 ? i / (rate * t.fadeIn) : 1,
        t.fadeOut > 0 ? (frames - i - 1) / (rate * t.fadeOut) : 1,
      );
      const pos = i * t.speed,
        phase = i % grain,
        weight =
          pitch === t.speed
            ? 1
            : 0.5 - 0.5 * Math.cos((2 * Math.PI * phase) / grain);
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
          (((a * weight + b * (1 - weight)) * fade * (t.gain + i * delta)) /
            100) *
          (1 - Math.max(0, ((ch ? -1 : 1) * t.pan) / 100));
      }
    }
  }
  return stereo(Object.keys(fx).length ? processMaster(out, fx) : out);
}
