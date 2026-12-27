import { expect, it } from "vitest";
import { reviewedMemory } from "../src/lib/utils/reviewedMemory";

it("keeps the active audience and expiry, highlights conflicting globals and prevents same-scope duplicates", () => {
  const notes = [
    { id: 1, text: "Units: imperial", project: null },
    { id: 2, text: "Units: metric", project: "P", tag: "High · @only Writer" },
  ];
  const draft = reviewedMemory(notes, "P", "  Units: metric ", "Editor", 7);
  expect(draft.error).toBe("");
  expect(draft.matches).toMatchObject([
    { kind: "Possible conflict", note: notes[0] },
  ]);
  expect(draft.request).toEqual({
    id: null,
    text: "Units: metric",
    tag: "@only Editor",
    project: "P",
    days: 7,
  });
  expect(
    reviewedMemory(notes, "P", "Units: metric", "writer", 7).error,
  ).toContain("Already");
  expect(
    reviewedMemory(notes, "P", "x".repeat(800), undefined, 0).error,
  ).toContain("Shorten");
  expect(reviewedMemory([], "P", "private", "", 7).error).toContain(
    "assistant",
  );
  expect(reviewedMemory([], "P", "private", undefined, -3).error).toContain(
    "expiry",
  );
});
