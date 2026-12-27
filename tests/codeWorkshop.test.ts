import { expect, it } from "vitest";
import { codeLines, locateLine, lineWindow } from "../src/lib/utils/codeSource";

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
