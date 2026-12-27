import { expect, it } from "vitest";
import { checkCriteria, referenceChecks } from "../src/lib/utils/codeCriteria";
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
it("checks escaped JSON keys, exact scalar types and array items without prototype traversal", () => {
  const file = {
    name: "config.json",
    text: '{"a/b~c":[false,null,"yes",12],"__proto__":false}',
  };
  const errors = (input: string) =>
    checkCriteria(file, input).filter((x) => x.error);
  expect(
    errors(
      'at /a~1b~0c/0 = false\nat /a~1b~0c/1 = null\nat /a~1b~0c/2 = "yes"\nat /a~1b~0c/3 = 12\nat /__proto__ = false',
    ),
  ).toEqual([]);
  for (const rule of [
    "at /constructor = null",
    "at /a~1b~0c/length = 4",
    "at /a~1b~0c/00 = false",
    "at /a~1b~0c/0 = 0",
    "at /a~1b~0c = []",
    "at /~2 = false",
    "at /__proto__ = 1e500",
    "at /x = no",
  ])
    expect(errors(rule)).toHaveLength(1);
  expect(checkCriteria({ ...file, text: "{" }, "at /x = null")[0].error).toBe(
    "Invalid JSON.",
  );
});
it("suggests plain numeric assertions from visible reference rows only", () => {
  const excerpt =
    "3 | assert(sum(2, 3) === 5);\n4 | assert(sum(-1,1) === 0);\n5 | assert(process() === other());\n6 | assert(bad() === 2); run();\n7 | assert(sum(2, 3) === 5);";
  expect(referenceChecks(excerpt, "")).toEqual([
    "sum(2, 3) = 5",
    "sum(-1,1) = 0",
  ]);
  expect(referenceChecks(excerpt, "sum(2, 3) = 5")).toEqual(["sum(-1,1) = 0"]);
});
