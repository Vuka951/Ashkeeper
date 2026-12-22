import { expect, test } from "vitest";
import { start, record, step } from "../src/lib/utils/editHistory";

test("Undo keeps a typing burst together, preserves other fields, and branches safely", () => {
  const a = record(record(start(""), "N", "npc", 10), "Nora", "npc", 50);
  const b = record(a, "Nora · sailor", "job", 60);
  const c = step(b, false);
  expect(c.present).toBe("Nora");
  expect(step(c, false).present).toBe("");
  expect(step(c, true).present).toBe("Nora · sailor");
  const diverged = record(c, "Nora · merchant");
  expect(step(diverged, true)).toBe(diverged);
  expect(record(a, "Nora II", "npc", 5000).past).toEqual(["", "Nora"]);
});
test("Deleting an entry can restore the full linked scene within the history limit", () => {
  const original = [
    { id: "A", links: ["B"] },
    { id: "B", links: ["A"] },
  ];
  const first = record(start(original), [{ id: "A", links: [] }]);
  expect(step(first, false).present).toEqual(original);
  let h = first;
  for (let i = 0; i < 50; i++) h = record(h, []);
  expect(h.past.length).toBe(12);
});
