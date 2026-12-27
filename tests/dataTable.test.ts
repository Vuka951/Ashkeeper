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
import { filterRecords } from "../src/lib/utils/dataTable";
test("finds canonically equivalent labels and keeps record references", () => {
  const { rows } = readTable("name,value\nAnn,100\nÉlise,200", ",");
  expect(filterRecords(rows, "e\u0301", -1).map((r) => r.record)).toEqual([3]);
  expect(filterRecords(rows, "200", 0)).toEqual([]);
});
import { projectTable } from "../src/lib/utils/dataTable";
test("projection keeps repeated headings separate and drops hidden cells", () => {
  const data = readTable("a,a,b\nprivate,public,123", ",");
  const view = projectTable(data, new Set([1]));
  expect(view.headers).toEqual(["a"]);
  expect(view.rows).toEqual([{ record: 2, cells: ["public"] }]);
  expect(filterRecords(view.rows, "private", -1)).toHaveLength(0);
});
import { tableJSON } from "../src/lib/utils/dataTable";
test("draft and export encode hidden formatting without losing data", () => {
  const data = readTable("name\u202e,amount\nfirst\u2066,=2+2", ",");
  const output = tableJSON(data.headers, data.rows);
  expect(output).not.toMatch(/[\u202e\u2066]/);
  expect(JSON.parse(output)).toEqual(data);
});
test("keeps a short 5000-row handoff within the workshop source budget", () => {
  const data = readTable("name,n\n" + "A,1\n".repeat(5000), ",");
  const output = tableJSON(data.headers, data.rows);
  expect(output.length).toBeLessThan(240000);
  expect(output.split("\n")).toHaveLength(5002);
  expect(JSON.parse(output)).toEqual(data);
});
test("skips blank records and requests a separator for ambiguous widths", () => {
  expect(detectSeparator("\n\r\ngroup;name,detail\n100;ab", "test.csv")).toBe(
    ";",
  );
  expect(detectSeparator("group;name,detail\n100;A,B", "test.csv")).toBe("");
  expect(
    detectSeparator('group;name,detail\n100;"A,\nB"\n200;next', "test.csv"),
  ).toBe(";");
});
