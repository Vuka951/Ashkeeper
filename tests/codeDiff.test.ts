import { expect, it } from "vitest";
import { patchName, unifiedDiff } from "../src/lib/utils/codeDiff";
it("preserves terminal newline changes and adjacent replacements", () => {
  const file = { name: "math.ts", text: "x\ny" };
  expect(unifiedDiff(file, [{ line: 2, before: "y", after: "z\n" }])).toBe(
    "--- a/math.ts\n+++ b/math.ts\n@@ -1,2 +1,2 @@\n x\n-y\n\\ No newline at end of file\n+z\n",
  );
  expect(
    unifiedDiff({ ...file, text: "x\ny\n" }, [
      { line: 3, before: "", after: "z" },
    ]),
  ).toContain("@@ -1,2 +1,3 @@\n x\n y\n+z\n\\ No newline at end of file\n");
  expect(
    unifiedDiff(file, [
      { line: 1, before: "x", after: "a" },
      { line: 2, before: "y", after: "b" },
    ]),
  ).toContain(
    "-x\n-y\n\\ No newline at end of file\n+a\n+b\n\\ No newline at end of file\n",
  );
});
it("shifts later hunk coordinates and keeps paths out of headers", () => {
  const file = {
    name: "../path/file.ts",
    text: Array.from({ length: 12 }, (_, i) => String(i + 1)).join("\n"),
  };
  const patch = unifiedDiff(file, [
    { line: 1, before: "1", after: "1\nNew" },
    { line: 12, before: "12", after: "" },
  ]);
  expect(patch).toContain("@@ -1,4 +1,5 @@\n");
  expect(patch).toContain("@@ -9,4 +10,3 @@\n");
  expect(patch).not.toContain("../");
  for (const bad of [
    "../../a.ts",
    ".git/config",
    "x\ny",
    "C:\\file",
    "a b.ts",
    "-a.ts",
  ])
    expect(patchName(bad)).toBe("source.txt");
});
