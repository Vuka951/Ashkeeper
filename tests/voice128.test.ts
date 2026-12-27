import { expect, test } from "vitest";
import { voiceCommand } from "../src/lib/utils/speech";

test("local replay handles polite Whisper transcriptions without rerunning requests", () => {
  for (const phrase of [
    "Repeat that.",
    "Please, say that again!",
    "Repeat your last answer, please.",
    " Repeat your reply ",
  ])
    expect(voiceCommand(phrase)).toBe("repeat");
});
test("end applies to standalone utterances only", () => {
  for (const phrase of ["Please stop listening!", "End voice chat, please."])
    expect(voiceCommand(phrase)).toBe("end");
  for (const phrase of [
    "How do I stop listening?",
    "Repeat that image with snow.",
    "Say that again in French",
    "“Repeat that”",
    "Please repeat the command.",
  ])
    expect(voiceCommand(phrase)).toBe("ask");
});
