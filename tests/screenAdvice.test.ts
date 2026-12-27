import { expect, vi, test } from "vitest";
import { screenAdvice, explainScreen } from "../src/lib/queries/screenAdvice";
const explanation = {
  line: 1,
  meaning: "This document is read-only.",
  check: "Is there a lock icon?",
};
test("Screen observations cite actual selected content, rejecting extra fields, links and out of range references", () => {
  const lines = ["Locked"];
  expect(screenAdvice(JSON.stringify(explanation), lines)).toMatchObject({
    evidence: "Locked",
  });
  for (const changes of [
    { line: "1" },
    { line: 0 },
    { line: 2 },
    { check: "https://site" },
    { action: "press" },
    { meaning: "\u202ehello" },
  ]) {
    expect(
      screenAdvice(JSON.stringify({ ...explanation, ...changes }), lines),
    ).toBeUndefined();
  }
});
test("A single bounded local call receives only the explicitly selected OCR lines", async () => {
  const generate = vi.fn<NonNullable<Parameters<typeof explainScreen>[2]>>(
    async ({ emit }) => {
      emit(JSON.stringify(explanation));
      return { truncated: false } as never;
    },
  );
  await expect(
    explainScreen("local", "Open\nLocked", generate),
  ).rejects.toThrow("one line");
  expect(await explainScreen("local", "Locked", generate)).toMatchObject({
    evidence: "Locked",
  });
  const req = generate.mock.calls[0][0];
  expect(req.images).toBeUndefined();
  expect(req.messages).toHaveLength(2);
  expect(req.settings?.max_tokens).toBe(160);
  expect(JSON.parse(req.messages[1].content)).toEqual([
    { line: 1, text: "Locked" },
  ]);
  await expect(
    explainScreen("local", "too long".repeat(200), generate),
  ).rejects.toThrow();
  expect(generate).toHaveBeenCalledOnce();
  generate.mockResolvedValueOnce(null);
  expect(await explainScreen("local", "Cancelled", generate)).toBeNull();
});
