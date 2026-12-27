import { expect, it } from "vitest";
import { checkCriteria } from "../src/lib/utils/codeCriteria";
const file = { name: "lib.rs", text: "fn sum() {\n  42\n}" };
it("checks literal requirements anywhere in complete source, without regular expressions", () => {
  expect(checkCriteria(file, "+ fn sum()\n- TODO")).toEqual([
    { rule: "+ fn sum()" },
    { rule: "- TODO" },
  ]);
  for (const rule of [
    "+ FN SUM()",
    "+ .*",
    "- 42",
    "?",
    "+ a\u202e",
    "+ a\n".repeat(13),
    "+ " + "x".repeat(1200),
  ])
    expect(checkCriteria(file, rule)[0].error).toBeTruthy();
  expect(checkCriteria(file, "   ")).toEqual([]);
});
