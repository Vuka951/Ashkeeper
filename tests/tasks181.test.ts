import { test, expect, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { addTasks, readTaskList } from "../src/lib/utils/projectTasks";
import { commitTasks, fetchTasks } from "../src/lib/queries/projectTasks";
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

test("project tasks trim and deduplicate only unfinished tasks", () => {
  const items = addTasks([], [" Sketch ", "sketch", "Write"]);
  expect(items.map((t) => t.title)).toEqual(["Sketch", "Write"]);
  expect(() => addTasks(items, ["WRITE"])).toThrow("already open");
  expect(addTasks([{ ...items[0], done: true }], ["Sketch"])).toHaveLength(2);
  expect(() => addTasks([], ["line\nbreak"])).toThrow("single line");
  expect(() =>
    readTaskList({ revision: "a", items: [items[0], items[0]] }),
  ).toThrow("safely");
});
test("reject stale or unreadable lists and failed writes without acknowledging a save", async () => {
  const initial = readTaskList(null);
  const tasks = addTasks([], ["Check status"]);
  const ipc = vi.mocked(invoke);
  ipc.mockResolvedValueOnce(JSON.stringify({ revision: "new", items: [] }));
  await expect(commitTasks("a", initial, tasks)).rejects.toThrow("changed");
  ipc.mockResolvedValueOnce("bad");
  await expect(fetchTasks("b")).rejects.toThrow();
  ipc.mockResolvedValueOnce(null).mockRejectedValueOnce(Error("locked"));
  await expect(commitTasks("a", initial, tasks)).rejects.toThrow("locked");
  expect(ipc).toHaveBeenCalledTimes(4);
  expect(ipc.mock.calls[3][1]).toMatchObject({
    scope: "a",
    kind: "project-tasks-v1",
  });
  expect(initial.items).toHaveLength(0);
});
test("an existing record containing literal null is not treated as an absent list", async () => {
  vi.mocked(invoke).mockResolvedValueOnce("null");
  await expect(fetchTasks("b")).rejects.toThrow("safely");
});
