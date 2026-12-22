import { test, expect } from "vitest";
import { recallCreations } from "../src/lib/utils/creationRecall";
test("creation recall needs relevance, respects budget and does not invent sources", () => {
  const rows: [string, string, string][] = [
    ["Wildlife", "image", "blue owl"],
    ["Hike", "map", "cave path"],
    ["Autumn", "image", "fox"],
  ];
  expect(recallCreations(rows, "What did we make?", 300)).toEqual([]);
  expect(recallCreations(rows, "What was the owl?", 300)).toEqual([
    "image · blue owl (chat Wildlife)",
  ]);
  expect(recallCreations(rows, "cave", 5)).toEqual([]);
});

test("Recent recall respects medium, deduplicates and skips oversized notes", () => {
  const rows: [string, string, string][] = [
    ["Nest", "music", "owl at midnight"],
    ["Woods", "image", "blue owl"],
    ["Copy", "image", "blue owl"],
    ["Old", "image", "brown owl"],
  ];
  expect(recallCreations(rows, "What was my latest picture?", 300)).toEqual([
    "image · blue owl (chat Woods)",
  ]);
  expect(recallCreations(rows, "owl", 300)).toHaveLength(2);
  expect(recallCreations(rows.slice(1), "owl", 300).join(" ")).not.toContain(
    "Copy",
  );
  expect(recallCreations(rows, "unrelated", 300)).toHaveLength(0);
});
