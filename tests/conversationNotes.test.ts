import { expect, it } from "vitest";
import { eligibleTurns } from "../src/lib/queries/intelligence";
import { appendExcerpts } from "../src/lib/utils/conversationNotes";
const turns = eligibleTurns([
  { role: "user", content: "First" },
  { role: "assistant", content: "Proposal" },
  { role: "user", content: "private", ignoreMemory: true },
  { role: "assistant", content: "secret" },
  { role: "user", content: "Second" },
  { role: "assistant", content: "Idea" },
]);
it("keeps chosen excerpts in source order without silently trimming the summary", () => {
  expect(appendExcerpts("Prior", turns, [5, 3, 1], false).text).toBe(
    "Prior\nUser · First\nUser · Second",
  );
  expect(appendExcerpts("", turns, [5], true).text).toBe(
    "User · Second\nAssistant suggestion · Idea",
  );
  expect(appendExcerpts("x".repeat(2000), turns, [1], false).ready).toBe(false);
  expect(appendExcerpts("", turns, [3], true).ready).toBe(false);
});
