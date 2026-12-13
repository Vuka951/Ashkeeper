import { insertSpeech, spokenText } from "../src/lib/utils/speech";
import { expect, test } from "vitest";
import { prompt } from "../src/lib/utils/prompt";
import { excerpt } from "../src/lib/utils/files";
test("search includes the relevant passage beyond the first four chunks", () => {
  const text = "a".repeat(9000) + " compiler";
  expect(excerpt(text, "Explain compiler")).toContain("compiler");
});
test("instructions and excerpts stay separate", () => {
  const p = prompt(
    [],
    "what?",
    { name: "a", instruction: "Use short sentences" },
    { name: "a.txt", text: "file data" },
  );
  expect(p[0].content).toContain("Use short sentences");
  expect(p[0].content).not.toContain("file data");
  expect(p[1].content).toContain("file data");
});
test("history drops old pairs without splitting a turn", () => {
  const p = prompt(
    [
      { role: "user", content: "x".repeat(9000) },
      { role: "assistant", content: "yes" },
      { role: "user", content: "why?" },
      { role: "assistant", content: "because" },
    ],
    "again",
    null,
    null,
  );
  expect(p.slice(1).map((x) => x.content)).toEqual([
    "why?",
    "because",
    "again",
  ]);
});

test("dictation preserves the surrounding draft", () => {
  expect(insertSpeech("one two", "and", 3, 3)).toEqual({
    value: "one and two",
    caret: 7,
  });
  expect(insertSpeech("one.", "more", 3, 3).value).toBe("one more.");
});
test("speech skips code fences and link destinations", () => {
  expect(
    spokenText("**Try** [this](https://local.test)\n```ts\nrun()\n```"),
  ).toBe("Try this\n Code block.");
});
