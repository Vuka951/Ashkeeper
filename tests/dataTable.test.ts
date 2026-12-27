import { expect, test } from "vitest";
import { readTable } from "../src/lib/utils/dataTable";
test("keeps quoted newlines and escaped separators in one record", () => {
  expect(readTable('a,b\r\n"1,2","3""4\r\n5"\r\n\r\n,\r\n', ",").rows).toEqual([
    { record: 2, cells: ["1,2", '3"4\n5'] },
    { record: 3, cells: ["", ""] },
  ]);
});
test("rejects malformed or oversized data", () => {
  for (const data of [
    '"1',
    '"1"2,3',
    "a,b\nc",
    "a,b\n1,2,3",
    "a,b\n" + "x".repeat(8001) + ",b",
    "a,b\n" + "1,2\n".repeat(5001),
  ])
    expect(() => readTable(data, ",")).toThrow();
});
import { detectSeparator } from "../src/lib/utils/dataTable";
test("recognizes semicolons without counting commas inside quoted labels", () => {
  expect(detectSeparator('"a,b,c";first\n1;2', "data.csv")).toBe(";");
  expect(detectSeparator("a,b,c", "data.tsv")).toBe("\t");
});
