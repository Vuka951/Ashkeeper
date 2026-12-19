import { expect, test } from "vitest";
import { recommend, unavailable, type Inventory } from "../src/lib/utils/setup";
function fresh(ram = 8): Inventory {
  return {
    device: {
      ram: ram * 2 ** 30,
      free: 30e9,
      cpu: "M1",
      arch: "aarch64",
      os: "macos",
      python: false,
      package: 22754654,
    },
    models: [],
    vision: {},
    ready: true,
    books: { installed: false },
    voice: { model: false, whisper: true, playback: true, kokoro: false },
    canvas: { ready: true, installed: [] },
    studio: {
      supported: true,
      runtime: false,
      music: 1704727702,
      sfx: 1704727702,
      shared: 785533888,
    },
  };
}
test("chat size accounts for memory and simultaneous tools", () => {
  expect(recommend(fresh(), ["chat"]).steps[0].id).toBe("2B");
  expect(recommend(fresh(), ["code"]).steps[0].id).toBe("4B");
  expect(recommend(fresh(), ["code", "voice", "vision"]).steps[0].id).toBe(
    "2B",
  );
  expect(recommend(fresh(16), ["vision"]).steps[0].id).toBe("4B");
  expect(recommend(fresh(4), ["voice"]).voicePack).toBe(false);
});
test("shared audio tools and weights count once", () => {
  const s = fresh();
  const result = recommend(s, ["music", "sfx"]);
  expect(result.total).toBe(s.device.package! + s.studio.music + 919193814);
  expect(result.missing.map((t) => t.id)).toEqual(["python", "music", "sfx"]);
  expect(
    recommend(s, ["voice", "music"]).steps.filter((t) => t.id === "python"),
  ).toHaveLength(1);
});
test("skip unavailable or installed items and warn about disk space", () => {
  const s = fresh();
  s.studio.supported = false;
  s.device.free = 1;
  expect(unavailable(s, "music")).toBeTruthy();
  expect(recommend(s, ["music", "art"]).missing.map((t) => t.id)).toEqual([
    "dreamshaper",
  ]);
  expect(recommend(s, ["art"]).tooLarge).toBe(true);
  s.models = [
    { name: "Qwen3.5-2B-Q4_K_M", size: 1280835840, id: "chat", thinking: true },
  ];
  s.vision.chat = { bytes: 668227264, installed: true };
  expect(recommend(s, ["vision", "chat"]).missing).toHaveLength(0);
  expect(recommend(s, ["vision", "books"]).missing.map((t) => t.id)).toEqual([
    "encoder",
  ]);
});
