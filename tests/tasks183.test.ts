import { test, expect } from "vitest";
import { localDay, validDay } from "../src/lib/utils/taskDate";
import { readTaskList } from "../src/lib/utils/projectTasks";

test("local day shortcuts stay on the selected calendar day across midnight and year boundaries", () => {
  expect(localDay(new Date(2026, 11, 31, 23, 59), 1)).toBe("2027-01-01");
  expect(localDay(new Date(2028, 1, 28, 0, 1), 1)).toBe("2028-02-29");
  expect(localDay(new Date(2027, 2, 13, 23, 59), 7)).toBe("2027-03-20");
});
test("reject ambiguous, invalid and injected due dates", () => {
  expect(validDay("2028-02-29")).toBe(true);
  for (const due of [
    "2026-02-29",
    "2027-01-00",
    "2028-02-30",
    "03/05/2026",
    "2028-02-20\nX",
    "0000-01-01",
    null,
  ]) {
    expect(validDay(due)).toBe(false);
    expect(() =>
      readTaskList({
        revision: "a",
        items: [{ id: "a", title: "Test", done: false, due }],
      }),
    ).toThrow("safely");
  }
});
