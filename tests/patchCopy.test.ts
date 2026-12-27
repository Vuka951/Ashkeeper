import { expect, test } from "vitest";
import { parsePatch } from "../src/lib/utils/patchReview";
import { checkCopy } from "../src/lib/utils/patchCopy";
const original = { name: "sum.ts", text: "first\r\nsecond\r\nthird\r\n" };
const patch = parsePatch(
  "--- a/sum.ts\n+++ b/sum.ts\n@@ -1,2 +1,3 @@\n first\n-second\n+new\n+more\n",
)[0];
test("compares context and deletion lines and preserves the rest", () => {
  expect(checkCopy(patch, original).text).toBe(
    "first\r\nnew\r\nmore\r\nthird\r\n",
  );
  expect(() => checkCopy(patch, { ...original, name: "a.ts" })).toThrow(
    "filename",
  );
  expect(() =>
    checkCopy(patch, { ...original, text: "different\nsecond\n" }),
  ).toThrow("line 1");
  expect(() =>
    checkCopy(patch, { ...original, text: "first\nsecond" }),
  ).toThrow("newline");
});
test("refuses ambiguous insertion and mixed endings", () => {
  const add = parsePatch(
    "--- a/sum.ts\n+++ b/sum.ts\n@@ -0,0 +1 @@\n+head\n",
  )[0];
  expect(() => checkCopy(add, original)).toThrow("insertion");
  expect(() =>
    checkCopy(patch, { ...original, text: "first\r\nsecond\n" }),
  ).toThrow("Mixed");
});
