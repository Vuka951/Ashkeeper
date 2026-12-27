import { expect, test } from "vitest";
import { taskCommand } from "../src/lib/utils/taskCommand";
import { taskReview } from "../src/lib/utils/taskReview";
const now = new Date(2026, 11, 31);
const task = {
  id: "a",
  title: "Drive to town",
  due: "2026-12-31",
  important: true,
  done: false,
};
const request = { kind: "move", title: task.title, when: "tomorrow" } as const;
test("preview a new due date while preserving title, priority, and previous schedule", () => {
  for (const input of [
    "Reschedule task Drive to town to tomorrow",
    "/tasks move Drive to town to tomorrow",
  ])
    expect(taskCommand(input)).toEqual(request);
  expect(taskReview([task], request, now).next).toEqual([
    { ...task, due: "2027-01-01" },
  ]);
  expect(
    taskReview([task], { ...request, when: "no date" }, now).next?.[0].due,
  ).toBeUndefined();
  expect(task.due).toBe("2026-12-31");
});
test("reject ambiguous timing, unchanged dates and completed items", () => {
  for (const when of ["next week", "today", "2027-02-29", "1/2"])
    expect(taskReview([task], { ...request, when }, now).next).toBeUndefined();
  expect(taskReview([{ ...task, done: true }], request, now).error).toMatch(
    "No matching",
  );
});
