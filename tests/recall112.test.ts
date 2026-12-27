import { expect, test } from "vitest";
import { resolveNotes } from "../src/lib/queries/memory";
const notes = ["Pet: Li", "Li: pilot", "Café: open", "Cafe\u0301: closed"].map(
  (text, id) => ({ text, id, project: null }),
);
test("short names and exact labels beat incidental mentions in tight contexts", () => {
  expect(resolveNotes(notes, undefined, "Who is Li?", 10).chosen).toEqual([
    notes[1],
  ]);
  expect(resolveNotes(notes, undefined, "Who is Lily?", 10).chosen).toEqual([
    notes[0],
  ]);
});
test("canonical spellings resolve together and never split conflicts", () => {
  expect(resolveNotes(notes, undefined, "Cafe\u0301?", 30).pairs).toEqual([
    "2 and 3",
  ]);
  expect(resolveNotes(notes, undefined, "Café?", 12).chosen).not.toContain(
    notes[2],
  );
});
