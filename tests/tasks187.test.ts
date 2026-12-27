import { test, expect } from "vitest";
import { focusTasks } from "../src/lib/utils/taskFocus";
const task = (id: string, after?: string, due?: string, important = false) => ({
  id,
  title: id,
  after,
  due,
  important,
  done: false,
});
test("focus propagates deadlines and priority along chains without changing stored tasks", () => {
  const items = [
    task("A", undefined, "2028-02-02"),
    task("D"),
    task("C", "B", "2028-02-06", true),
    task("B", "D"),
    task("E", "D", "2028-02-05"),
  ];
  const ranked = focusTasks(items);
  expect(ranked.map((r) => r.step.id)).toEqual(["D", "A"]);
  expect(ranked[0]).toMatchObject({
    due: "2028-02-05",
    important: true,
    unlocks: 3,
  });
  expect(items[1].due).toBeUndefined();
  expect(items[1].important).toBe(false);
  items[1].done = true;
  expect(focusTasks(items).map((r) => r.step.id)).toEqual(["B", "A", "E"]);
});
