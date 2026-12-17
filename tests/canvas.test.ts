import { test, expect } from "vitest";
import {
  presets,
  canvasPrompt,
  cleanRewrite,
  rewriteMessages,
} from "../src/lib/constants/canvas";
test("presets work without any LoRA downloads", () => {
  expect(presets.some((p) => "lora" in p)).toBe(false);
  for (const p of presets) {
    expect(canvasPrompt("  Red fox  ", p)).toContain("Red fox");
    expect(rewriteMessages(" Red fox ", p)[1]).toEqual({
      role: "user",
      content: "Red fox",
    });
  }
});
test("prompt editing strips wrappers and rejects directives or unusable output", () => {
  expect(cleanRewrite('Prompt: "Red fox"')).toBe("Red fox");
  for (const bad of [
    "",
    "<think>private</think>",
    "<lora:test:1>",
    "a".repeat(901),
    "\x00",
  ]) {
    expect(() => cleanRewrite(bad)).toThrow();
  }
});
