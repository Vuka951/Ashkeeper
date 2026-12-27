import { test, expect } from "vitest";
import { reviewedText } from "../src/lib/utils/reviewedText";
import { prompt } from "../src/lib/utils/prompt";
test("OCR text-only excerpts leave out the rest of the screen and do not inherit media IDs", () => {
  const value = reviewedText("private invoice 1234 hidden", 8, 20);
  expect(value).toEqual({
    name: "Reviewed text.txt",
    text: "invoice 1234",
    asText: true,
  });
  const request = prompt([], "Which invoice?", null, value);
  expect(request.at(-1)?.content).toContain("invoice 1234");
  expect(JSON.stringify(request)).not.toMatch(/hidden|private invoice/);
});
test("A caret copies all reviewed text, a blank selection never expands to the entire text", () => {
  expect(reviewedText("Edited text", 5, 5).text).toBe("Edited text");
  expect(() => reviewedText("Secret text", 6, 7)).toThrow();
});
