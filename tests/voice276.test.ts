import { test, expect } from "vitest";
import { voiceMode } from "../src/lib/utils/voiceMode";
test("one-turn choices preclude microphone overlap and listening after tools", () => {
  for (const mode of ["once", "text"] as const)
    expect(voiceMode(mode, true, true, true)).toMatchObject({
      single: true,
      overlap: false,
      followup: false,
      read: mode === "once",
    });
  expect(voiceMode("continuous", true, true, true)).toMatchObject({
    single: false,
    overlap: true,
    followup: true,
    read: true,
  });
});
test("no installed playback still allows a text-only turn", () => {
  expect(voiceMode("continuous", false, true, true)).toMatchObject({
    active: "text",
    single: true,
    read: false,
    overlap: false,
    followup: false,
  });
});
