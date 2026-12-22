import { expect, test } from "vitest";
import {
  memoryContext,
  memoryReview,
  forAssistant,
  type Memory,
} from "../src/lib/queries/memory";

const note = (
  id: number,
  text: string,
  project: string | null = "a",
  tag?: string,
): Memory => ({ id, text, project, tag });
const review = (left: string, right: string) =>
  memoryReview(note(1, left), [note(2, right)])[0]?.kind;
test("Flags opposite preferences and changed facts without inferring conflicts from one word", () => {
  expect(review("I prefer metric units.", "Use imperial units")).toBe(
    "Possible conflict",
  );
  expect(review("I like dragons", "Don't use dragons.")).toBe(
    "Possible conflict",
  );
  expect(review("My name is Sabine", "My name is Petra.")).toBe(
    "Possible conflict",
  );
  expect(review("Colour: red", "Colour = green")).toBe("Possible conflict");
  expect(review("The prince is alive", "The prince is dead.")).toBe(
    "Possible conflict",
  );
  expect(
    review("Use Markdown for documentation", "Avoid printing documentation"),
  ).toBeUndefined();
  expect(review("Never use cats", "Use catseye beads")).toBeUndefined();
  expect(review("I prefer tea.", "I prefer coffee.")).toBeUndefined();
  expect(review("Use short examples", "  use SHORT examples. ")).toBe(
    "Duplicate",
  );
  expect(review("Use very short examples", "Use short examples")).toBe(
    "Similar",
  );
});
test("Only active, overlapping memory scopes can conflict", () => {
  const a = note(1, "Language: English", "a", "High · @only Composer");
  const other = note(2, "Language: French", "b");
  const global = note(3, "Language: German", null);
  const expired = { ...note(4, "Language: Spanish"), expires: 100 };
  const writer = note(5, "Language: French", "a", "@only Writer");
  const restricted = note(6, "Language: Greek", "a", "Low · @only composer");
  const all = [a, other, global, expired, writer, restricted];
  expect(memoryReview(a, all, 100).map((r) => r.note.id)).toEqual([3, 6]);
  expect(memoryReview(global, all, 100)).toEqual([]);
  expect(memoryReview(expired, all, 100)).toEqual([]);
  const prompt = memoryContext(
    all.filter((n) => forAssistant(n, "Composer")),
    "a",
  );
  expect(prompt).not.toMatch(/French|Spanish/);
  expect(prompt).toContain("German");
  expect(prompt.indexOf("English")).toBeLessThan(prompt.indexOf("Greek"));
});
test("Project copies use a single prompt entry without mutating notes", () => {
  const notes = [
    note(1, "Same note", null),
    note(2, "Same note"),
    note(3, " Same note "),
  ];
  const prompt = memoryContext(notes, "a");
  expect(prompt.match(/Same note/g)).toHaveLength(1);
  expect(prompt).toContain("Project: Same note");
  expect(notes.map((n) => n.id)).toEqual([1, 2, 3]);
  expect(memoryContext([{ ...notes[0], expires: 1 }])).toBe("");
});
