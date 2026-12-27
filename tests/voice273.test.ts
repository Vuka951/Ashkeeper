import { expect, test } from "vitest";
import { spokenPunctuation } from "../src/lib/utils/spokenPunctuation";
test("opt-in English punctuation supports paragraphs and automatic trailing marks", () => {
  expect(
    spokenPunctuation(
      "Hello comma world full stop. New paragraph Any updates question mark?",
    ),
  ).toBe("Hello, world.\n\nAny updates?");
  expect(spokenPunctuation("Résumé colon first new line second")).toBe(
    "Résumé: first\nsecond",
  );
});
test("leave noncommands and similar words intact", () => {
  const words = "A colony of commandos, a new lineation and semicolons";
  expect(spokenPunctuation(words)).toBe(words);
});
