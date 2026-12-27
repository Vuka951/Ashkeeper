import { expect, it } from "vitest";
import { previewImport, readMemoryFile } from "../src/lib/utils/memoryImport";
it("validates imported restrictions, strips unrelated metadata and bounds each field", () => {
  expect(readMemoryFile('[{"text":" a ","project":"bad","id":9}]')).toEqual([
    { text: "a" },
  ]);
  for (const item of [
    { text: "a", tag: "High · @only" },
    { text: "a", tag: "x".repeat(41) },
    { text: "\0" },
    { text: "b", expires: 2.4 },
  ])
    expect(() => readMemoryFile(JSON.stringify([item]))).toThrow("note 1");
});
it("previews only exact same-scope duplicates, expiration and Unicode quota", () => {
  const notes = [
    { id: 1, text: "global", project: null },
    { id: 2, text: "🐝", project: "A" },
  ];
  const result = previewImport(
    notes,
    "A",
    [
      { text: "🐝" },
      { text: "global" },
      { text: "discard", expires: 10 },
      { text: "global" },
      { text: "Tea" },
    ],
    10,
  );
  expect(result).toMatchObject({
    duplicates: 2,
    expired: 1,
    size: 12,
    accepted: [{ text: "global" }, { text: "Tea" }],
  });
  expect(result.staged[0]).toMatchObject({
    index: 1,
    match: { kind: "Duplicate" },
  });
  expect(result.staged[1].index).toBe(4);
  expect(previewImport(notes, "A", [{ text: "x".repeat(799) }], 10).size).toBe(
    801,
  );
});
