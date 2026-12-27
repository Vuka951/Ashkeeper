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
