import { test, expect } from "vitest";
import { voiceRecovery } from "../src/lib/utils/speech";

test("voice recovery suggests a specific step without hiding unrelated failures", () => {
  expect(voiceRecovery(new Error("No speech detected."))).toContain(
    "microphone",
  );
  expect(
    voiceRecovery(
      "Transcription failed. Check your Whisper model and whisper-cli version.",
    ),
  ).toContain("Voice settings");
  expect(
    voiceRecovery("Lost the microphone. Check your input device."),
  ).toContain("default input");
  expect(voiceRecovery(new Error("Permission denied"))).toBe(
    "Permission denied",
  );
});
