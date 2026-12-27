import { expect, it } from "vitest";
import { inspectSource } from "../src/lib/utils/codeInspection";
import { checkCriteria } from "../src/lib/utils/codeCriteria";

async function example(text: string, criteria = "add(2,3) = 5") {
  const file = { name: "lib.ts", text };
  const result = await inspectSource({ ...file, criteria });
  return checkCriteria(file, criteria, result.examples)[0];
}
it("compares typed arithmetic returns using exact safe integers and reports mismatches", async () => {
  const code = "export function add(a:number,b:number) { return a + b; }";
  expect((await example(code)).error).toBeUndefined();
  expect((await example(code, "add(-2,3) = 1")).error).toBeUndefined();
  expect((await example(code, "add(0,0) = 1")).error).toContain("Calculated 0");
  expect(
    (await example("function add(a,b){return -a + 2*b + 1;}")).error,
  ).toBeUndefined();
});
it("refuses dynamic behavior, unsafe arithmetic, global access and ambiguous inputs", async () => {
  for (const term of [
    "a + b + x",
    "a + b + Math.random()",
    "b.constructor",
    "b()",
    "a=5",
    "a++",
    "a / b",
    "1/0",
    "a + '3'",
    "9007199254740991 + a",
    "-(".repeat(22) + "5" + ")".repeat(22),
  ]) {
    expect(
      (await example("function add(a,b){return " + term + ";}")).error,
    ).toContain("Cannot check");
  }
  for (const source of [
    "async function add(a,b){return a+b;}",
    "function add(a,b){throw Error(); return a + b;}",
    "const add=(a,b)=>a+b;",
    "function add(a){return a + 3;}",
  ])
    expect((await example(source)).error).toBeTruthy();
});
it("compares baseline and revision on the identical example", async () => {
  const result = await inspectSource({
    name: "x.ts",
    criteria: "add(2,3) = 5",
    baseline: "function add(a,b){return a-b;}",
    text: "function add(a,b){return a+b;}",
  });
  expect(result.previousExamples?.[0].comparison?.value).toBe(-1);
  expect(result.examples?.[0].comparison?.value).toBe(5);
});
