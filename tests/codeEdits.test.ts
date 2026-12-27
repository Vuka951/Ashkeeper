import { expect, it } from "vitest";
import { lineDiff, readEdits } from "../src/lib/utils/codeEdits";
const rows: [number, string][] = [
  [7, "  return a - b;"],
  [8, "}"],
];
const change = { line: 7, before: "  return a - b;", after: "  return a + b;" };
function read(...edits: unknown[]) {
  return readEdits(JSON.stringify({ edits }), rows);
}
it("anchors only exact visible lines and sorts independent changes", () => {
  const second = { line: 8, before: "}", after: "}\n// End" };
  expect(read(second, change)).toEqual([change, second]);
  expect(lineDiff(second)).toEqual("- }\n+ }\n+ // End");
  expect(
    readEdits(
      "```json\n" + JSON.stringify({ edits: [change] }) + "\n```",
      rows,
    ),
  ).toEqual([change]);
});
it("fails an entire batch on a stale, duplicate, hidden or off-screen edit", () => {
  for (const bad of [
    { line: 1 },
    { line: "7" },
    { before: "return a - b;" },
    { after: null },
    { after: change.before },
    { after: "\u202e" },
    { path: "/tmp/alt" },
    { after: "\ud834" },
  ]) {
    expect(() => read({ ...change, ...bad })).toThrow();
  }
  expect(() => read(change, change)).toThrow();
  expect(() =>
    read(change, { line: 8, before: "stale", after: "ok" }),
  ).toThrow();
  expect(() => readEdits("run this now", rows)).toThrow();
  expect(() => read()).toThrow();
});
