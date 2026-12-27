import { expect, test } from "vitest";
import { attachmentText, documentSet } from "../src/lib/utils/files";
test("order and remove sources without retaining a duplicate of every document", () => {
  const a = { name: "a.ts", text: "first" },
    b = { name: "b.ts", text: "second" };
  const file = documentSet([b, a])!;
  expect(file.text).toBe("");
  expect(attachmentText(file, "line 1")).toBe(
    "File: b.ts\n1 | second\n\nFile: a.ts\n1 | first",
  );
  expect(attachmentText(documentSet([a])!, "line 1")).toBe("1 | first");
  expect(documentSet([])).toBeNull();
  expect(() => documentSet(Array(5).fill(a))).toThrow();
});
