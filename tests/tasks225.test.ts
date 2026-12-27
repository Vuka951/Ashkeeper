import { expect, test } from "vitest";
import { taskCommand } from "../src/lib/utils/taskCommand";
import { taskReview } from "../src/lib/utils/taskReview";
const task = { id: "a", title: "Book hall", done: false };
const request = { kind: "status", title: "Book hall", done: true } as const;
test("prepare a completion for one exact title without changing current state", () => {
  expect(taskCommand("Complete task Book hall")).toEqual(request);
  expect(taskCommand("/tasks done Book hall")).toEqual(request);
  expect(taskCommand("/task done Book hall")?.kind).toBe("add");
  expect(
    taskReview([task], { ...request, title: "BOOK   HALL" }).next?.[0].done,
  ).toBe(true);
  expect(task.done).toBe(false);
  expect(taskReview([task], { ...request, title: "book" }).error).toMatch(
    "No matching",
  );
});
test("reject ambiguous reopen and blocked completion", () => {
  expect(
    taskReview(
      [
        { ...task, done: true },
        { ...task, id: "b", done: true },
      ],
      { ...request, done: false },
    ).error,
  ).toMatch("Several");
  expect(
    taskReview(
      [
        { ...task, after: "b" },
        { ...task, id: "b", title: "Pay" },
      ],
      request,
    ).error,
  ).toMatch("prerequisite");
});
