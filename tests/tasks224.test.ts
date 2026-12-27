import { expect, test } from "vitest";
import { taskCommand } from "../src/lib/utils/taskCommand";
import { nextStep } from "../src/lib/utils/taskPath";
test("explain urgency inherited through the project without mixing other branches", () => {
  expect(taskCommand("What should I work on next?")).toEqual({
    kind: "agenda",
    filter: "next",
  });
  expect(nextStep([])).toBeUndefined();
  const t = { id: "a", title: "Book", done: false };
  const next = nextStep([
    t,
    { ...t, id: "b", title: "Choose", after: "a", important: true },
    { ...t, id: "c", title: "Ship", after: "b", due: "2030-01-01" },
    { ...t, id: "d", title: "Else", due: "2029-01-01" },
  ]);
  expect(next?.step).toEqual(t);
  expect(next?.direct.map((t) => t.title)).toEqual(["Choose"]);
  expect(next?.priorities.map((t) => t.title)).toEqual(["Choose"]);
  expect(next?.deadlines.map((t) => t.title)).toEqual(["Ship"]);
  expect(next?.unlocks).toBe(2);
});
