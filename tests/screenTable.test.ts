import { expect, test } from "vitest";
import { screenTable } from "../src/lib/utils/screenTable";
test("OCR table guesses only consistent bounded delimiters", () => {
  for (const line of ["Item\tCount", "| Item | Count |", "Item   Count"])
    expect(screenTable(line + "\n" + line)).toEqual([
      ["Item", "Count"],
      ["Item", "Count"],
    ]);
  for (const text of [
    "A B\nC D",
    "A|B\nC",
    "x\ty\nz|w",
    "A|B\nC||D",
    "|A|B|",
    "x|y\n" + "x".repeat(301) + "|z",
    Array(101).fill("a|b|c|d").join("\n"),
  ])
    expect(screenTable(text)).toBeUndefined();
  expect(screenTable("New York  12\nSeattle  3")).toEqual([
    ["New York", "12"],
    ["Seattle", "3"],
  ]);
});
test("TSV preserves text with a literal prefix for formula-like cells and rejects ambiguous records", async () => {
  const { tableText } = await import("../src/lib/utils/screenTable");
  for (const value of ["=SUM(A1)", "+23", "@X", "-2", "＝1+1"]) {
    expect(
      tableText([
        ["Name", "Data"],
        ["草稿", "  " + value],
      ]),
    ).toBe("Name\tData\n草稿\t'" + value);
  }
  for (const value of [
    '"hello"',
    "foo\tbar",
    "\nnew",
    "a\u2028b",
    "x\u202ey",
    "",
    "long".repeat(90),
  ])
    expect(
      tableText([
        ["Name", "Data"],
        ["a", value],
      ]),
    ).toBeUndefined();
});
