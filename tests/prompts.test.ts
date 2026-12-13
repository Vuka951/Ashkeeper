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
