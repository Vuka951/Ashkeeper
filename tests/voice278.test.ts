import { test, expect } from "vitest";
import { defaultSample, voiceSample } from "../src/lib/utils/voiceSample";
test("voice preview shows the locally spoken wording and rejects unusable samples", () => {
  expect(voiceSample("  ")?.text).toBe(defaultSample);
  expect(voiceSample("Read [the note](https://example.invalid)")?.spoken).toBe(
    "Read the note",
  );
  expect(voiceSample("***")).toBeUndefined();
  expect(voiceSample("abc\0def")).toBeUndefined();
  expect(voiceSample("a".repeat(401))).toBeUndefined();
});
