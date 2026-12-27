import { expect, it } from "vitest";
import { findNotes } from "../src/lib/queries/useCurrentNotes";
it("searches whole words or partial phrases across category and note without exposing expired results", () => {
  const items = [
    { id: 1, text: "Morning Café", tag: "High · Work", project: null },
    {
      id: 2,
      text: "Hidden",
      tag: "@only Writer",
      project: null,
      expires: 1000,
    },
    {
      id: 3,
      text: "Evening",
      tag: "@only Writer",
      project: null,
      expires: 1050,
    },
  ];
  expect(findNotes(items, "Cafe\u0301 work", "priority", 1000)).toEqual([
    items[0],
  ]);
  expect(findNotes(items, "", "expiring", 1000)).toEqual([items[2]]);
  expect(findNotes(items, "writer", "restricted", 1000)).toEqual([items[2]]);
  expect(findNotes(items, "", "", 2000)).toEqual([items[0]]);
});
