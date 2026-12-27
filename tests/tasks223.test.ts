import { expect, test } from "vitest";
import { taskCommand } from "../src/lib/utils/taskCommand";
import { agendaAnswer } from "../src/lib/utils/agendaAnswer";
test("recognize standalone agenda questions without intercepting discussion", () => {
  for (const input of [
    "What’s due today?",
    "What tasks are due today?",
    "Show me my project tasks today",
    "/tasks today",
  ])
    expect(taskCommand(input)).toEqual({ kind: "agenda", filter: "today" });
  expect(taskCommand("Show tasks from the document")).toBeUndefined();
});
test("agenda excludes completed work and separates late tasks from today", () => {
  const rows = [
    undefined,
    "2025-03-08",
    "2025-03-09",
    "2025-03-10",
    "2025-03-09",
  ].map((due, i) => ({ id: String(i), title: String(i), due, done: i === 4 }));
  const now = new Date(2025, 2, 9, 23);
  for (const [i, filter] of (
    ["undated", "overdue", "today", "tomorrow", "done"] as const
  ).entries())
    expect(agendaAnswer(rows, filter, now)).toEqual([rows[i]]);
  expect(agendaAnswer(rows, "open", now).map((t) => t.id)).toEqual([
    "1",
    "2",
    "3",
    "0",
  ]);
});
