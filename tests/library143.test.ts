import { expect, test } from "vitest";
import { selectPassages, citationWarning } from "../src/lib/queries/library";
const hits = ["One", "One", "Two", "Three"].map((text, i) => ({
  text,
  name: "same.pdf",
  book: i === 3 ? 2 : 1,
  part: i,
  page: i + 1,
  shelf: "s",
}));
test("comparisons cover multiple sources while ordinary search keeps rank", () => {
  expect(selectPassages(hits, "Compare them", 2)).toEqual([hits[0], hits[3]]);
  expect(selectPassages(hits, "What happened?", 2)).toEqual([hits[0], hits[2]]);
  expect(selectPassages(hits, "Both", 3)).toEqual([hits[0], hits[3], hits[2]]);
});
test("citation warnings distinguish unknown numbers from links and code", () => {
  expect(citationWarning("Hello [1] and [2]", 2)).toBe("");
  expect(citationWarning("Hello [0] and [4] [4]", 2)).toBe(
    "No corresponding passage for [0], [4].",
  );
  expect(citationWarning("Look at `foo[9]` or [5](doc)", 2)).toContain(
    "No numbered",
  );
});
