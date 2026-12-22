import { expect, test } from "vitest";
import {
  clip,
  detectBeat,
  splitClip,
  renderTracks,
  stereo,
} from "../src/lib/utils/timeline";
test("beat estimate follows repeated attacks and rejects silence", async () => {
  const signal = new Float32Array(88200 * 5);
  expect(detectBeat(await stereo(signal).arrayBuffer())).toBeUndefined();
  for (let i = 8820; i < signal.length; i += 44100)
    signal.fill(0.5, i, i + 300);
  expect(detectBeat(await stereo(signal).arrayBuffer())).toEqual({
    tempo: 120,
    period: 0.5,
    phase: 0.1,
  });
});
test("split preserves source time and linear gain at the join", () => {
  const [a, b] = splitClip(
    { ...clip(1, 10), offset: 4, start: 1, speed: 2, endGain: 0 },
    2.5,
  );
  expect(a).toMatchObject({ length: 5, endGain: 40 });
  expect(b).toMatchObject({ offset: 9, start: 3.5, gain: 40, endGain: 0 });
});
test("preview renders a finite section at an absolute time with gain automation", async () => {
  const audio = await stereo(new Float32Array(88200).fill(0.5)).arrayBuffer();
  const track = { ...clip(1, 1), start: 900, endGain: 0 };
  const wav = await renderTracks([track], async () => audio, {}, 900.5);
  const pcm = new Int16Array(await wav.arrayBuffer(), 44);
  expect(pcm.length).toBe(44100);
  expect(pcm[0]).toBeGreaterThan(6500);
  expect(pcm.at(-1)).toBe(0);
});
