import { expect, test } from "vitest";
import { excerpt } from "../src/lib/utils/files";
test("prefer exact quoted phrases across chunk edges to scattered terms", () => {
  const file =
    "blue ".repeat(950) +
    "z".repeat(946) +
    "blue moon" +
    " remainder".repeat(1200);
  const result = excerpt(file, 'Find "blue moon"', 1);
  expect(result).toContain("blue moon");
  expect(result.length).toBeLessThanOrEqual(1050);
});
test("long documents retain order and match accented requests", () => {
  const file = "early café" + ".".repeat(150000) + "later café";
  const result = excerpt(file, "cafe\u0301", 2);
  expect(result).toMatch(/early café[\s\S]*later café/);
  expect(excerpt(file, "", 0)).toBe("");
  expect(excerpt(file, "", 200).length).toBeLessThan(4300);
});
