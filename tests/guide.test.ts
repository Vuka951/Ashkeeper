import { expect, test } from "vitest";
import {
  guideMatches,
  guideAction,
  helpQuestion,
  openRequest,
  helpPrompt,
} from "../src/lib/utils/guide";
test.each([
  ["Where is my workspace?", "workspace"],
  ["Where are the assistants?", "cinders"],
  ["How do I make a cave map in Ashkeeper?", "canvas"],
  ["/help voice conversation", "voice"],
  ["/help", "guide"],
])("Guide answers %s", (q, panel) => {
  const query = helpQuestion(q)!;
  const hits = guideMatches(query);
  expect(guideAction(hits[0])?.panel).toBe(panel);
  const messages = helpPrompt(query, hits);
  expect(messages).toHaveLength(2);
  expect(messages[1].content).toContain(hits[0].name);
});
test("Only whole navigation requests open tools", () => {
  expect(openRequest("Show me the assistants")).toBe("cinders");
  expect(openRequest("Can you open my workspace?")).toBe("workspace");
  expect(openRequest("Open Canvas and erase the image")).toBeUndefined();
  expect(openRequest("Explain this: open Library")).toBeUndefined();
  expect(helpQuestion("How do I paint a canvas with oils?")).toBeUndefined();
  expect(guideMatches("xyzzy")).toEqual([]);
});

test("Specific help omits incidental mentions and help examples", () => {
  expect(
    guideMatches("How do I make a cave map in Ashkeeper?").map((h) => h.name),
  ).toEqual(["Top-down cave maps"]);
});
