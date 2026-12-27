import { expect, test } from "vitest";
import { readTable } from "../src/lib/utils/dataTable";
import { decimal, orderRecords } from "../src/lib/utils/dataAnalysis";
const { rows } = readTable("a,b\na,-3\nb,\nc,0.2\nd,0.11\ne,0.20", ",");
test("sorts decimals exactly with stable ties, blanks last and no source mutation", () => {
  expect(orderRecords(rows, 1, "desc").map((r) => r.record)).toEqual([
    4, 6, 5, 2, 3,
  ]);
  expect(rows[0].record).toBe(2);
  expect(decimal("9007199254740993")).toBe(9007199254740993000000000n);
  expect(decimal("1e5")).toBeNull();
});
import { profileColumn } from "../src/lib/utils/dataAnalysis";
test("reports blanks and exact decimal statistics separately from text", () => {
  expect(profileColumn(rows, 1)).toMatchObject({
    blank: 1,
    distinct: 4,
    numbers: 4,
    total: "-2.49",
    mean: "-0.6225",
    rounded: false,
    low: "-3",
    high: "0.2",
  });
  expect(
    profileColumn(readTable("a,b\nx,0\ny,0\nz,-1", ",").rows, 1),
  ).toMatchObject({ mean: "-0.333333333", rounded: true });
});
import { inspectColumn } from "../src/lib/utils/dataAnalysis";
test("retains every exact repeated nonblank key, including __proto__", () => {
  const data = readTable("a,b\na,__proto__\nb,\nc, __proto__\nd, \ne,3", ",");
  expect(inspectColumn(data.rows, 1, "repeat").map((r) => r.record)).toEqual([
    2, 4,
  ]);
  expect(inspectColumn(data.rows, 1, "blank")).toHaveLength(2);
  expect(inspectColumn(data.rows, 1, "text")).toHaveLength(2);
});
