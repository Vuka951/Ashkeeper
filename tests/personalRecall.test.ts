import { expect, it } from "vitest";
import { memoryReview, resolveNotes } from "../src/lib/queries/memory";
const note = (id: number, text: string) => ({ id, text, project: null });
it("ranks explicit personal questions under a small allowance without changing values", () => {
  for (const [text, question] of [
    ["I go by Zoë", "What should you call me?"],
    ["I live in Novi Sad", "Where am I based?"],
    ["Age: 35", "How old am I?"],
    ["Time zone: PST", "What is my local time?"],
    ["Units: metric", "Do I prefer metric or imperial?"],
  ]) {
    const selected = resolveNotes(
      [{ ...note(1, "High"), tag: "High · Work" }, note(2, text)],
      undefined,
      question,
      text.length + 1,
    );
    expect(selected.chosen).toEqual([note(2, text)]);
  }
});
it("compares personal labels and statements without conflating legal and preferred names", () => {
  expect(
    memoryReview(note(1, "I go by Zoë."), [
      note(2, "My preferred name is Eva"),
    ])[0].kind,
  ).toBe("Possible conflict");
  expect(
    memoryReview(note(1, "I live in Novi Sad"), [
      note(2, "Location: Novi Sad"),
    ])[0].kind,
  ).toBe("Duplicate");
  expect(
    memoryReview(note(1, "I use metric units"), [note(2, "Units: imperial")])[0]
      .kind,
  ).toBe("Possible conflict");
  expect(
    memoryReview(note(1, "I go by Zoë"), [note(2, "My name is Eva")]),
  ).toEqual([]);
});

it("keeps conflicting unit requests together even when one uses imperative wording", () => {
  const notes = [
    note(1, "I prefer metric units."),
    note(2, "Use imperial units"),
  ];
  expect(resolveNotes(notes, undefined, "Which units?").pairs).toEqual([
    "1 and 2",
  ]);
  expect(
    resolveNotes(notes, undefined, "Which units?", 25).chosen,
  ).toHaveLength(0);
});
