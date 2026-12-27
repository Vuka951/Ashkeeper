import { expect, test } from "vitest";
import { taskCommand } from "../src/lib/utils/taskCommand";
import { taskSchedule } from "../src/lib/utils/taskSchedule";
test("review transitive conflicts once and choose the earliest deadline", () => {
  expect(taskCommand("Review my task schedule")).toEqual({
    kind: "agenda",
    filter: "review",
  });
  const t = { id: "a", title: "A", done: false, due: "2026-03-20" };
  const warnings = taskSchedule([
    t,
    { ...t, id: "b", after: "a", due: undefined },
    { ...t, id: "c", after: "b", due: "2026-03-18" },
    { ...t, id: "d", after: "a", due: "2026-03-19" },
  ]);
  expect(warnings.map((w) => [w.task.id, w.target.id])).toEqual([
    ["a", "c"],
    ["b", "c"],
  ]);
  expect(taskSchedule([t, { ...t, id: "b", after: "a" }])).toEqual([]);
  expect(
    taskSchedule([
      { ...t, done: true },
      { ...t, id: "b", after: "a", due: "2026-03-18" },
    ]),
  ).toEqual([]);
});
test("handle a 500-step chain without recursion", () => {
  const rows = Array.from({ length: 500 }, (_, i) => ({
    id: String(i),
    title: String(i),
    done: false,
    after: i ? String(i - 1) : undefined,
    due: i === 499 ? "2030-01-01" : undefined,
  }));
  expect(taskSchedule(rows)).toHaveLength(499);
});
