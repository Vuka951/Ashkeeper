import { expect, test } from "vitest";
import { numberedRows, parsePatch } from "../src/lib/utils/patchReview";
const sample =
  "--- a/src/sum.ts\n+++ b/src/sum.ts\n@@ -1,2 +1,2 @@\n keep\n-old\n+new\n";
test("reads only complete, bounded changes for existing files", () => {
  expect(parsePatch(sample)[0]).toMatchObject({
    name: "src/sum.ts",
    ins: 1,
    del: 1,
  });
  expect(parsePatch(sample.replaceAll("\n", "\r\n"))[0].hunks[0].rows).toEqual([
    " keep",
    "-old",
    "+new",
  ]);
  for (const invalid of [
    sample.slice(0, -6),
    sample + sample,
    sample.replaceAll("src", ".."),
    sample.replace("+1,2", "+2,2"),
    sample.replace("old", "\0"),
    sample.replace("old", "a".repeat(5001)),
  ])
    expect(() => parsePatch(invalid)).toThrow();
});

test("numbering keeps separate positions after inserting lines", () => {
  const h = parsePatch(sample.replace("+1,2", "+1,3") + "+tail\n")[0].hunks[0];
  expect(
    numberedRows(h, true)
      .split("\n")
      .map((row) => row.trim()),
  ).toEqual(["2        -old", "2  +new", "3  +tail"]);
});

test("tracks missing final newlines on either side", () => {
  const marker = "\\ No newline at end of file\n";
  const h = parsePatch(sample.replace("-old\n", "-old\n" + marker) + marker)[0]
    .hunks[0];
  expect(h.oldBare && h.newBare).toBe(true);
  expect(() =>
    parsePatch(sample.replace(" keep\n", " keep\n" + marker)),
  ).toThrow();
});

import { patchWarnings, visibleCharacters } from "../src/lib/utils/patchChecks";
test("exposes confusing text and flags private values without repeating them", () => {
  const h = parsePatch(
    sample.replace("+new", '+password="example-value" // \u202e'),
  )[0].hunks[0];
  expect(patchWarnings(h)).toHaveLength(2);
  expect(patchWarnings(h).join(" ")).not.toContain("example-value");
  expect(visibleCharacters("a\u202eb")).toBe("a[U+202E]b");
});
test("file navigation rejects invisible path separators and duplicate paths", () => {
  const source = "--- a/file.ts\n+++ b/file.ts\n@@ -1 +1 @@\n-a\n+b\n";
  expect(parsePatch(source + source.replaceAll("file", "other"))).toHaveLength(
    2,
  );
  expect(() => parsePatch(source + source)).toThrow();
  expect(() => parsePatch(source.replaceAll("file", "file\u2028"))).toThrow();
});
test("checks indented conflict markers", () => {
  const h = parsePatch(sample.replace("+new", "+  <<<<<<< ours"))[0].hunks[0];
  expect(patchWarnings(h).join(" ")).toContain("conflict");
});
