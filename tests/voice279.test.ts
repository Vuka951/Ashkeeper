import { test, expect } from "vitest";
import { voicePreferences } from "../src/lib/utils/voicePreferences";
test("voice settings inherit per field and respect explicit system default", () => {
  const settings = new Map([
    ["voice.speaker", "Daniel"],
    ["voice.speed", "220"],
    ["voice.lang", "en"],
    ["voice.lang.a", "sr"],
    ["voice.speaker.a", ""],
  ]);
  const read = { getItem: (key: string) => settings.get(key) ?? null };
  expect(voicePreferences(read, "a")).toEqual({
    speaker: "",
    speed: 220,
    lang: "sr",
    override: true,
  });
  expect(voicePreferences(read, "b")).toEqual({
    speaker: "Daniel",
    speed: 220,
    lang: "en",
    override: false,
  });
  settings.set("voice.speed.b", "999");
  settings.set("voice.lang.b", "constructor");
  expect(voicePreferences(read, "b")).toMatchObject({ speed: 220, lang: "en" });
  settings.clear();
  expect(voicePreferences(read)).toEqual({
    speaker: "",
    speed: 180,
    lang: "auto",
    override: false,
  });
});
