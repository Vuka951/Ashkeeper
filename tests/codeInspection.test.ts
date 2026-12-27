import { expect, it } from "vitest";
import { inspectSource } from "../src/lib/utils/codeInspection";

it("parses JS, TS and JSX as data, including unresolved imports and throws", async () => {
  for (const [name, text] of [
    ["a.cjs", "throw Error('do not run');"],
    ["a.ts", "import 'missing'; const a:number = 1;"],
    ["a.tsx", "const x = <div />;"],
  ]) {
    expect((await inspectSource({ name, text })).issue).toBeUndefined();
  }
});
it("reports both thrown and recovered parse errors with 1-based positions", async () => {
  const inspect = (text: string) => inspectSource({ name: "a.js", text });
  expect((await inspect("x();\nconst bad =")).issue).toBe(
    "Line 2, column 12 · unexpected token",
  );
  expect((await inspect("let x; let x;")).issue).toMatch(
    /Line 1, column 12 .*redeclaration/,
  );
});
it("compares revised syntax with the original independently", async () => {
  const text = "export const okay = true;",
    baseline = "export const broken =";
  const repair = await inspectSource({ name: "x.ts", text, baseline });
  expect(repair.issue).toBeUndefined();
  expect(repair.originalIssue).toContain("unexpected token");
  const regression = await inspectSource({
    name: "x.ts",
    text: baseline,
    baseline: text,
  });
  expect(regression.issue).toContain("unexpected token");
  expect(regression.originalIssue).toBeUndefined();
});
