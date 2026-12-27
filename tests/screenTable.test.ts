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
