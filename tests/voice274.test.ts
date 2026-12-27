import { test, expect } from "vitest";
import {
  readCorrections,
  correctTranscript,
} from "../src/lib/utils/transcriptCorrections";
test("literal corrections use whole phrases, prioritize long names, and never cascade", () => {
  const rules = [
    { from: "ash", to: "fire" },
    { from: "ash keeper", to: "Ashkeeper" },
    { from: "fire", to: "coal" },
    { from: "C++", to: "$1" },
    { from: "niš", to: "Niš" },
  ];
  expect(
    correctTranscript("ASH keeper, ash, ashtray, fire, C++ Niš!", rules),
  ).toBe("Ashkeeper, fire, ashtray, coal, $1 Niš!");
});
test("reject malformed, duplicate or unbounded word lists", () => {
  for (const rules of [
    [{}],
    [{ from: "x", to: "a\nb" }],
    [
      { from: "X", to: "b" },
      { from: " x", to: "c" },
    ],
    Array(33),
  ])
    expect(() => readCorrections(rules)).toThrow();
});
test("reapplying an expanding phrase cannot grow transcripts indefinitely", () => {
  const rule = { from: "x", to: "x ".repeat(40) };
  expect(() => correctTranscript("x ".repeat(400), [rule])).toThrow("too long");
});
