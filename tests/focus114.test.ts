import { expect, test } from "vitest";
import { prompt } from "../src/lib/utils/prompt";
import type { Message } from "../src/lib/types/chat";
const q: Message = { role: "user", content: "Which vessel sailed?" };
const a: Message = {
  role: "assistant",
  content:
    "coast ".repeat(1200) + "Windward sailed Tuesday" + " harbor".repeat(900),
};
test("recover a relevant span even when the previous answer alone overflows", () => {
  const messages = prompt([q, a], "What day did Windward sail?", null, null);
  expect(messages[1].content).toContain("Windward sailed Tuesday");
  expect(messages[1].content.length).toBeLessThan(1800);
  expect(messages.at(-1)?.content).toBe("What day did Windward sail?");
});
test("never turn private, unfinished or tool answers into excerpts", () => {
  const messages = prompt(
    [
      q,
      { ...a, tool: true },
      q,
      { ...a, stopped: true },
      { ...q, ignoreMemory: true },
      a,
    ],
    "Windward",
    null,
    null,
  );
  expect(messages).toHaveLength(2);
});
