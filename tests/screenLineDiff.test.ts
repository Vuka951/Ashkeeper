import { expect, test } from "vitest";
import { screenLineDiff } from "../src/lib/utils/screenLineDiff";
test("OCR alignment preserves repeated lines, original ordinals and new endings", () => {
  expect(
    screenLineDiff(
      ["Open", "Stay", "Stay", "Status"],
      ["Done", "Stay", "Status", "Next"],
    ),
  ).toEqual([
    { side: "first", line: 1, text: "Open" },
    { side: "second", line: 1, text: "Done" },
    { side: "first", line: 3, text: "Stay" },
    { side: "second", line: 4, text: "Next" },
  ]);
  expect(screenLineDiff(["a"], ["a"])).toEqual([]);
  expect(screenLineDiff([], ["a"])).toHaveLength(1);
  expect(() => screenLineDiff(["a"], Array(121).fill("a"))).toThrow(
    "120 lines",
  );
});
