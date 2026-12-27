import { test, expect } from "vitest";
import { voiceCommand, replaySpeed } from "../src/lib/utils/speech";
test("pace changes affect only a single local replay within native limits", () => {
  expect(replaySpeed(180, voiceCommand("Repeat that slower."))).toBe(140);
  expect(replaySpeed(120, voiceCommand("Please say that more slowly."))).toBe(
    100,
  );
  expect(replaySpeed(240, voiceCommand("Say that again faster, please!"))).toBe(
    260,
  );
  expect(replaySpeed(180, voiceCommand("Repeat that."))).toBe(180);
  for (const words of [
    "Tell her to say that faster",
    "Repeat that slower in English",
    "Repeat that slower and open files",
  ])
    expect(voiceCommand(words)).toBe("ask");
});
