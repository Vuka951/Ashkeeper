import { expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { codeBundle } from "../src/lib/utils/codeBundle";
import { readAttachment } from "../src/lib/utils/files";

it("exports validated text and selected changes with fixed archive paths and preserves UTF-8 markers", async () => {
  const file = await readAttachment(
    new File(["\ufeffa\r\nb\r\n"], "../file.ts"),
  );
  const edit = { line: 2, before: "b", after: "c\nd" };
  const archive = unzipSync(
    new Uint8Array(await codeBundle(file, [edit]).arrayBuffer()),
  );
  expect(Object.keys(archive)).toEqual([
    "revised.txt",
    "changes.diff",
    "changes.json",
  ]);
  expect(strFromU8(archive["changes.diff"])).toContain(
    "--- a/source.txt\n+++ b/source.txt\n@@ -1,2 +1,3 @@\n \ufeffa\r\n-b\r\n+c\r\n+d\r\n",
  );
  expect(archive["revised.txt"].slice(0, 3)).toEqual(
    new Uint8Array([0xef, 0xbb, 0xbf]),
  );
  expect(strFromU8(archive["revised.txt"].slice(3))).toBe("a\r\nc\r\nd\r\n");
  expect(JSON.parse(strFromU8(archive["changes.json"]))).toMatchObject({
    filename: "../file.ts",
    edits: [edit],
    executed: false,
  });
  expect(() => codeBundle(file, [{ ...edit, before: "stale" }])).toThrow();
});

it("binds verification to the exact accepted revision and omits local rules", async () => {
  const { evidence } = await import("../src/lib/utils/codeEvidence");
  const { original, revise } = await import("../src/lib/utils/codeRevisions");
  const file = { name: "a.ts", text: "export const a=0;" };
  const edit = { line: 1, before: file.text, after: "export const a=1;" };
  const rule = "- private value";
  const proof = evidence(edit.after, [{ rule }], [{ rule, error: "missing" }], {
    issue: undefined,
    originalIssue: undefined,
    examples: [],
    previousExamples: [],
    notes: ["Added exports (1) · a"],
  });
  const copy = revise(original(file), edit.after, [edit], proof).present
    .previous!;
  const zip = unzipSync(
    new Uint8Array(
      await codeBundle(copy.file, copy.edits, copy.proof).arrayBuffer(),
    ),
  );
  const json = strFromU8(zip["changes.json"]);
  expect(json).not.toContain("private value");
  expect(JSON.parse(json).verification).toMatchObject({
    acceptanceChecksPassed: 1,
    previouslyFailing: 1,
    executed: false,
    typeChecked: false,
    syntax: "Babel parsed the revision",
  });
  expect(() =>
    codeBundle(file, [{ ...edit, after: "export const a=2;" }], proof),
  ).toThrow("stale");
  expect(() => evidence(edit.after, [{ rule, error: "no" }], [])).toThrow(
    "failed",
  );
});
