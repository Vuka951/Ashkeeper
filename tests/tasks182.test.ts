import { test, expect } from "vitest";
import { taskSuggestions } from "../src/lib/utils/taskSuggestions";

test("offer visible list items without adopting completed or fenced instructions", () => {
  expect(
    taskSuggestions(
      "Intro\n- [ ] **Read** notes\n1. Read notes\n* [X] Sent\n> - Quoted\n~~~text\n- Example\n~~~\n2) Decide\n```\n- unfinished",
    ),
  ).toEqual(["Read notes", "Decide"]);
});
test("bound suggestions and avoid silently truncating long item titles", () => {
  expect(taskSuggestions("- " + "X".repeat(241))).toHaveLength(0);
  expect(
    taskSuggestions(
      Array.from({ length: 50 }, (_, i) => "- Item " + i).join("\n"),
    ),
  ).toHaveLength(24);
});
test("exclude the final incomplete item at the scan boundary", () => {
  expect(taskSuggestions("X".repeat(31990) + "\n- first ten chapters")).toEqual(
    [],
  );
});
