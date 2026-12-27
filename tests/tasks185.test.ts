import { test, expect } from "vitest";
import { addTasks, editTask } from "../src/lib/utils/projectTasks";
test("links are opt-in and editable without changing other tasks", () => {
  const plain = addTasks([], ["First"]);
  expect(plain[0].chat).toBeUndefined();
  const items = addTasks(plain, ["Second"], "chat-1");
  const next = editTask(items, items[1], {
    ...items[1],
    title: " Revised ",
    chat: undefined,
  });
  expect(next[1]).toMatchObject({ title: "Revised", chat: undefined });
  expect(items[1].chat).toBe("chat-1");
  expect(() =>
    editTask(items, items[1], { ...items[1], title: "first" }),
  ).toThrow("already open");
  expect(() => editTask(next, items[1], items[1])).toThrow("changed");
});
