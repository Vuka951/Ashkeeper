import { expect, test } from "vitest";
import { trackLevel } from "../src/components/chat/useSceneMix";
import {
  lyricsText,
  matchWords,
  syncedLyrics,
  stereoPart,
} from "../src/lib/utils/songEdits";

test("Scene focus lowers the other group while preserving individual levels", () => {
  expect(trackLevel("Balanced", true, 60)).toBe(60);
  expect(trackLevel("Effects", true, 60)).toBe(12);
  expect(trackLevel("Music", false, 30)).toBe(6);
  expect(trackLevel("Music", true, 0)).toBe(0);
});
test("Stereo separation preserves the source and recombines without clipping", () => {
  const wav = new ArrayBuffer(52);
  const v = new DataView(wav);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint16(34, 16, true);
  v.setUint32(36, 0x64617461);
  const samples = new Int16Array(wav, 44);
  samples.set([500, -100, -32768, 32767]);
  const centre = new Int16Array(stereoPart(wav, "centre"), 44);
  const sides = new Int16Array(stereoPart(wav, "sides"), 44);
  expect([...samples]).toEqual([500, -100, -32768, 32767]);
  expect([...centre]).toEqual([200, 200, 0, 0]);
  expect([...sides]).toEqual([300, -300, -32767, 32767]);
  samples.fill(100);
  expect(() => stereoPart(wav, "sides")).toThrow("no audible");
  expect(() => stereoPart(new ArrayBuffer(8), "centre")).toThrow("stereo");
});
test("Whisper matches repeated lyrics in sequence and keeps the author's text", () => {
  const lines = lyricsText("[Verse]\nWalk home!\n[Chorus]\nWalk home!");
  const words: [string, number][] = [
    ["Intro", 0],
    [" walk", 540],
    [" home,", 1300],
    ["walk", 3321],
    [" home.", 4100],
  ];
  const starts = matchWords(lines, words, 5);
  expect(starts).toEqual([0.54, 3.321]);
  const result = syncedLyrics(lines, starts, 5);
  expect(result).toContain("00:00:00,540 --> 00:00:03,321\nWalk home!");
  expect(result).toContain("00:00:03,321 --> 00:00:05,000");
  expect(() => matchWords(lines, words.slice(0, 3), 5)).toThrow("missed");
  expect(() => syncedLyrics(lines, [1, 1.0001], 5)).toThrow("playback");
  expect(() => syncedLyrics(lines, [1, 5], 5)).toThrow("playback");
});
