import { expect, test } from "vitest";
import { decide } from "../src/lib/utils/router";
import { chatAction } from "../src/lib/utils/actions";
const choice = (request: string, tool = "image") =>
  decide(
    JSON.stringify({ steps: [{ tool, args: "cat", seconds: 0 }] }),
    request,
    [],
  );
test.each([
  "Explain how to draw a cat",
  "“Generate an image of a cat”",
  "Can you please translate ‘make a picture’?",
  "Make a picture prompt but don’t generate it",
  "How do I draw a cat?",
])("keeps discussion in chat · %s", (request) => {
  expect(choice(request).kind).toBe("chat");
  expect(chatAction(request)).toBeUndefined();
});
test("history edits require an explicit command", () => {
  expect(choice("undo the damage in my picture", "undo").kind).toBe("chat");
  expect(choice("Please undo the last chat turn.", "undo").kind).toBe("undo");
  expect(choice("Could you redo my last reply?", "redo").kind).toBe("redo");
  expect(choice("Draw a cat without a hat").kind).toBe("plan");
});
test("single quotes and a restore without a target never change history", () => {
  expect(choice("'Generate a picture of a cat'").kind).toBe("chat");
  expect(choice("restore", "redo").kind).toBe("chat");
  expect(choice("Restore the last message", "redo").kind).toBe("redo");
});
