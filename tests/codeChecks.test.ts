import { expect, it } from "vitest";
import { checkEdits, reviewEdits } from "../src/lib/utils/codeChecks";
const json = { name: "source.json", text: '{\r\n  "test": false\r\n}\r\n' };
const edit = { line: 2, before: '  "test": false', after: '  "test": true' };
it("checks a whole JSON document without normalising newlines", () => {
  const after = '  "test": true,\n  "value": 2';
  const result = checkEdits(json, [{ ...edit, after }]);
  expect(result.text).toBe('{\r\n  "test": true,\r\n  "value": 2\r\n}\r\n');
  expect(result.checks).toContain("Full JSON parses");
  expect(checkEdits(json, [edit]).text).toBe(
    json.text.replace("false", "true"),
  );
  expect(reviewEdits(json, [{ ...edit, after: '"test":' }]).error).toContain(
    "JSON",
  );
});
it("blocks stale lines and conflict markers, warns on placeholders and indentation", () => {
  const file = { name: "one.py", text: edit.before };
  const change = { ...edit, line: 1 };
  expect(() => checkEdits(file, [edit])).toThrow("changed");
  expect(() =>
    checkEdits(file, [{ ...change, after: "x\n<<<<<<< branch" }]),
  ).toThrow("conflict");
  expect(
    checkEdits(file, [{ ...change, after: "pass # TODO " }]).warnings,
  ).toHaveLength(3);
});

it("rechecks manual replacements and excludes unselected edits", () => {
  expect(reviewEdits(json, []).error).toContain("Select");
  expect(reviewEdits(json, [{ ...edit, after: "\u202e" }]).error).toContain(
    "Hidden",
  );
  expect(reviewEdits(json, [{ ...edit, after: edit.before }]).error).toContain(
    "No line",
  );
  expect(reviewEdits(json, [edit]).result?.selected).toEqual([edit]);
});
