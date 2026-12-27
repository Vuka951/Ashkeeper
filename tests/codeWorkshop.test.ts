import { expect, it } from "vitest";
import {
  referenceExcerpt,
  codeLines,
  locateLine,
  lineWindow,
} from "../src/lib/utils/codeSource";

it("bounds complete source windows, preserves facts and excludes extracted PDFs", () => {
  const file = { name: "lib.rs", text: "fn a() {}\r\nfn prune() {}\r\n" };
  const { lines, eol } = codeLines(file);
  expect(eol).toBe("\r\n");
  expect(locateLine(lines!, "Change prune")).toBe(2);
  expect(locateLine(lines!, "Change line 1 in prune")).toBe(1);
  expect(lineWindow(lines!, 2)).toEqual([
    [1, "fn a() {}"],
    [2, "fn prune() {}"],
    [3, ""],
  ]);
  expect(lineWindow(["a", "b".repeat(3000)], 2)).toEqual([]);
  expect(lineWindow(Array(300).fill("a"), 250)).toHaveLength(48);
  expect(codeLines({ ...file, name: "scan.pdf" }).error).toBeTruthy();
  expect(codeLines({ ...file, text: "a\r\nb\nc" }).error).toBeTruthy();
  expect(codeLines({ ...file, text: "x".repeat(240001) }).error).toBeTruthy();
});

it("limits read-only context to a second selected excerpt even when the main request has a line number", () => {
  const file = {
    name: "spec.ts",
    text: ["unrelated", ...Array(90).fill("// tests"), "assert(prune(1))"].join(
      "\n",
    ),
  };
  const context = referenceExcerpt(file, "Check prune on line 1", 600);
  expect(context?.lines).toContain("assert(prune(1))");
  expect(context?.lines).not.toContain("unrelated");
  expect(context?.lines.length).toBeLessThan(200);
  expect(
    referenceExcerpt({ ...file, text: "x".repeat(900) }, "", 600),
  ).toBeUndefined();
});
it("bounds newline-heavy sources and prevents misleading control characters in untouched lines", () => {
  for (const text of [
    "\n".repeat(240000),
    "ok\n//\u202e",
    "\u061c",
    "\ud800",
    "a\u200fb",
  ])
    expect(codeLines({ name: "app.ts", text }).error).toBeTruthy();
  expect(
    codeLines({ name: "app.ts", text: "// 🐦\r\nconst bird = 2;\r\n" }).lines,
  ).toHaveLength(3);
  expect(codeLines({ name: "bad\n.ts", text: "ok" }).error).toBeTruthy();
});
