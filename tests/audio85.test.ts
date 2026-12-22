import { expect, test, vi } from "vitest";
import { scoreDuration, scoreLevel } from "../src/components/chat/useSceneMix";
import { backingTrack } from "../src/lib/utils/songEdits";
import { stereo } from "../src/lib/utils/timeline";
import { collectAdventureMedia } from "../src/lib/utils/adventureMedia";

test("automated score is seamless, equal-power and follows the intended tempo", () => {
  expect(scoreDuration(96)).toBe(40);
  expect(scoreDuration(120)).toBe(32);
  expect(scoreDuration(0)).toBe(40);
  expect(scoreLevel("Explore", 0)).toBe(1);
  expect(scoreLevel("Explore", 1)).toBe(1);
  expect(scoreLevel("Danger", 0.6)).toBe(1);
  for (let i = 0; i < 1000; i++) {
    const a = scoreLevel("Explore", i / 1000);
    const b = scoreLevel("Danger", i / 1000);
    expect(a * a + b * b).toBeCloseTo(1, 6);
  }
});
test("backing subtraction keeps stereo placement, preserves source and avoids wrapping", async () => {
  const original = await stereo(new Float32Array(4)).arrayBuffer();
  const voice = original.slice(0);
  new Int16Array(original, 44).set([3200, 2100, -32000, 32000]);
  new Int16Array(voice, 44).set([1200, 1200, 2000, -2000]);
  const backing = backingTrack(original, voice);
  expect([...new Int16Array(backing, 44)]).toEqual([2000, 900, -32768, 32767]);
  expect([...new Int16Array(original, 44)]).toEqual([
    3200, 2100, -32000, 32000,
  ]);
  expect(() => backingTrack(original, voice.slice(0, 44))).toThrow(
    "different lengths",
  );
});
test("adventure media visits only the selected session, preserves fog and respects the project allowlist", async () => {
  const places = [
    {
      id: "a",
      name: "Cave",
      image: 3,
      music: 7,
      ambience: 9,
      cues: [7],
      fog: [2],
      notes: "hidden text",
      links: ["b"],
    },
    { id: "b", name: "Private", image: 2, music: 8 },
    { id: "c", name: "Hero", image: 5, ambience: 7 },
  ];
  const read = {
    image: vi.fn(async () => "aW1n"),
    audio: vi.fn(async () => stereo(new Float32Array(2)).arrayBuffer()),
    prepare: vi.fn(async () => new Uint8Array([8])),
  };
  const result = await collectAdventureMedia(
    places,
    new Set(["a", "c"]),
    { images: [2, 3], audio: [7, 8] },
    read,
  );
  expect(read.image.mock.calls).toEqual([[3]]);
  expect(read.audio.mock.calls).toEqual([[7]]);
  expect(read.prepare.mock.calls).toEqual([
    ["data:image/png;base64,aW1n", [2]],
  ]);
  expect(Object.keys(result.files)).toEqual([
    "art/scene-1.png",
    "audio/track-7.wav",
  ]);
  expect(result.links.filter((m) => m.omitted)).toHaveLength(2);
  expect(
    result.links.filter((m) => m.file === "audio/track-7.wav"),
  ).toHaveLength(3);
  expect(JSON.stringify(result)).not.toMatch(/hidden text|Private/);
});
test("adventure skips missing, remote or invalid assets and never includes raw imported bytes", async () => {
  const read = {
    image: vi.fn(async () => "unused"),
    audio: vi.fn(async () => {
      throw Error("missing");
    }),
    prepare: vi.fn(async () => new Uint8Array([8])),
  };
  const result = await collectAdventureMedia(
    [
      { id: "a", name: "Ocean", art: "https://example.invalid", music: 3 },
      {
        id: "b",
        name: "Town",
        art: "data:image/png;base64,V29ybGQ=",
        fog: [-1],
      },
    ],
    new Set(["a", "b"]),
    { images: [], audio: [3] },
    read,
  );
  expect(read.prepare).not.toHaveBeenCalled();
  expect(Object.keys(result.files)).toHaveLength(0);
  expect(result.links.filter((m) => m.omitted)).toHaveLength(3);
});
