import { expect, test } from "vitest";
import { taskCommand } from "../src/lib/utils/taskCommand";
import { assignDays, taskWeek } from "../src/lib/utils/taskWeek";
const now = new Date(2026, 0, 31);
const rows = [
  { id: "a", title: "A", done: false },
  { id: "b", title: "B", done: false, after: "a", due: "2026-01-31" },
  { id: "c", title: "C", done: false },
  { id: "d", title: "D", done: false, due: "2026-02-01" },
];
test("plan a week around existing commitments and inherited deadlines", () => {
  expect(taskCommand("Plan my project tasks for the week")).toEqual({
    kind: "week",
  });
  const slots = taskWeek(rows, now);
  expect(slots[0]).toMatchObject({
    day: "2026-01-31",
    count: 1,
    suggestion: rows[0],
  });
  expect(slots[1].suggestion).toBeUndefined();
  expect(slots[2].suggestion).toEqual(rows[2]);
  expect(slots.at(-1)?.day).toBe("2026-02-06");
});
test("apply opted-in suggestions only, guarding against obsolete choices", () => {
  expect(assignDays(rows, now, ["c"])).toEqual([
    rows[0],
    rows[1],
    { ...rows[2], due: "2026-02-02" },
    rows[3],
  ]);
  expect(() => assignDays(rows, now, ["b"])).toThrow("Review");
  expect(() => assignDays(rows, now, [])).toThrow("Review");
});
