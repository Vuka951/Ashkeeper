import { test, expect } from "vitest";
import { start } from "../src/lib/utils/editHistory";
import {
  applyTaskChange,
  removeCompleted,
  toggleTask,
} from "../src/lib/utils/taskChanges";
import { type ProjectTask } from "../src/lib/utils/projectTasks";

test("undo and redo filtered cleanup restore the exact graph and leave unrelated finished tasks alone", () => {
  const items: ProjectTask[] = [
    { id: "a", title: "A", done: true },
    { id: "b", title: "B", done: false, after: "a" },
    { id: "c", title: "C", done: true },
  ];
  const state = applyTaskChange(start(items), (rows) =>
    removeCompleted(rows, new Set(["a", "b"])),
  );
  expect(state.present).toEqual([{ ...items[1], after: undefined }, items[2]]);
  const before = applyTaskChange(state, "undo");
  expect(before.present).toEqual(items);
  expect(applyTaskChange(before, "redo").present).toEqual(state.present);
  expect(
    applyTaskChange(before, (rows) => toggleTask(rows, "b")).future,
  ).toHaveLength(0);
});
test("reject duplicate open work when reopening an earlier task", () => {
  expect(() =>
    toggleTask(
      [
        { id: "a", title: "Call", done: true },
        { id: "b", title: "call", done: false },
      ],
      "a",
    ),
  ).toThrow("already open");
});
