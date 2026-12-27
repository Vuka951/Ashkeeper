import { test, expect } from "vitest";
import { checkTaskLinks, prerequisites } from "../src/lib/utils/taskLinks";
import { readTaskList } from "../src/lib/utils/projectTasks";
const tasks = ["a", "b", "c", "d"].map((id, i) => ({
  id,
  title: id,
  done: i === 0,
  after: i === 1 ? "a" : i === 2 ? "b" : undefined,
}));
test("prerequisites exclude the current item, downstream tasks and unfinished work for a completed task", () => {
  checkTaskLinks(tasks);
  expect(prerequisites(tasks, tasks[1]).map((t) => t.id)).toEqual(["a", "d"]);
  expect(prerequisites(tasks, tasks[0])).toEqual([]);
});
test("reject missing, cyclic and contradictory links during writes and recovery", () => {
  expect(() => checkTaskLinks(tasks.slice(1))).toThrow("depends");
  expect(() =>
    readTaskList({
      revision: "a",
      items: [tasks[0], { ...tasks[1], after: "c" }, tasks[2]],
    }),
  ).toThrow("each other");
  expect(() =>
    checkTaskLinks([tasks[0], tasks[1], { ...tasks[2], done: true }]),
  ).toThrow("prerequisite");
});
