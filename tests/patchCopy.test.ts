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
test("selection computes against the original coordinates and validates omitted sections", () => {
  const file = parsePatch(
    "--- a/sum.ts\n+++ b/sum.ts\n@@ -1 +1,2 @@\n-first\n+one\n+two\n@@ -3 +4 @@\n-third\n+end\n",
  )[0];
  expect(checkCopy(file, original, new Set([1])).text).toBe(
    "first\r\nsecond\r\nend\r\n",
  );
  expect(() =>
    checkCopy(
      file,
      { ...original, text: "conflict\nsecond\nthird\n" },
      new Set([1]),
    ),
  ).toThrow("line 1");
});

import { patchArchive } from "../src/lib/utils/patchReport";
import { unzipSync, strFromU8 } from "fflate";
test("writes a fixed inert filename without chat or removed lines", async () => {
  const entries = unzipSync(
    new Uint8Array(
      await patchArchive(patch, original, new Set([0])).arrayBuffer(),
    ),
  );
  expect(Object.keys(entries)).toEqual(["revised.txt", "review.json"]);
  expect(strFromU8(entries["revised.txt"])).not.toContain("second");
  expect(JSON.parse(strFromU8(entries["review.json"]))).toMatchObject({
    sections: [1],
    executed: false,
  });
  expect(() => patchArchive(patch, original, new Set())).toThrow();
});
import { reviewedSource } from "../src/lib/utils/patchCopy";
test("workshop attachment keeps the revised text and BOM without directory names", () => {
  const [file] = parsePatch(
    "--- a/folder/file.ts\n+++ b/folder/file.ts\n@@ -1 +1 @@\n-a\n+b\n",
  );
  expect(reviewedSource(file, "\ufeffb\n")).toMatchObject({
    name: "file.ts",
    text: "b\n",
    bom: true,
  });
  expect(reviewedSource(file, "b\u202e")).toBeUndefined();
  expect(reviewedSource(file, "")).toBeUndefined();
});
import { selectedChecks } from "../src/lib/utils/patchChecks";
test("review counts selected context separately from edits", () => {
  expect(
    selectedChecks([...patch.hunks, ...patch.hunks], new Set([0])),
  ).toEqual({ inserted: 2, deleted: 1, context: 1 });
});
test("warns about unchanged private values outside the patch without echoing them", () => {
  const copy = checkCopy(patch, {
    ...original,
    text: original.text + "\r\n".repeat(12001) + 'password="example-value"',
  });
  expect(copy.warnings.join(" ")).toContain("Revised copy · line 12006");
  expect(copy.warnings.join(" ")).not.toContain("example-value");
});
