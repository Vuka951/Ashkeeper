import { test, expect } from "vitest";
import { taskDraft, taskMarkdown } from "../src/lib/utils/taskBrief";
const tasks = [
  { id: "private-1", title: "Book hall", chat: "secret-chat", done: true },
  {
    id: "private-2",
    title: "Invite [A](https://local) <script>",
    after: "private-1",
    due: "2028-04-04",
    done: false,
  },
];
test("Markdown checklists preserve status, dates and in-view references, with no executable markup or source IDs", () => {
  const text = taskMarkdown(tasks);
  expect(text).toContain("- [x] 1. Book hall");
  expect(text).toContain("Due 2028-04-04 · After task 1");
  expect(text).not.toMatch(/<script>|\]\(https:|secret-chat|private-/);
  const filtered = taskMarkdown(tasks.slice(1));
  expect(filtered).toContain("Prerequisite outside this list");
  expect(filtered).not.toContain("Book hall");
});
test("planning drafts stay bounded, omit chat links and keep valid records when truncated", () => {
  const result = taskDraft(
    Array.from({ length: 60 }, (_, i) => ({
      ...tasks[0],
      id: String(i),
      title: '"'.repeat(240),
    })),
  );
  expect(result.count).toBeLessThan(12);
  expect(result.text.length).toBeLessThanOrEqual(4000);
  expect(JSON.parse(result.text.split("\n")[1])).toHaveLength(result.count);
  expect(result.text).not.toContain("secret-chat");
});
