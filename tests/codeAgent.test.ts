import { expect, it, vi } from "vitest";
import { codeCall, type Brief } from "../src/lib/queries/codeAgent";
import type { reply } from "../src/lib/queries/desktop";
const input: Brief = {
  name: "math.ts",
  goal: "Fix addition",
  source: [[2, "  return a - b;"]],
};
it("submits only the supplied brief without hidden history, routing or personal instructions", async () => {
  const signal = new AbortController().signal;
  const generated: typeof reply = async (r) => {
    expect(r.settings?.temperature).toBe(0);
    expect(r.settings).not.toHaveProperty("instructions");
    expect(r.messages).toEqual([
      { role: "system", content: "plan" },
      { role: "user", content: JSON.stringify(input) },
    ]);
    r.emit("Check line 2.");
    return { truncated: false } as Awaited<ReturnType<typeof reply>>;
  };
  expect(await codeCall("m", "plan", input, signal, generated)).toBe(
    "Check line 2.",
  );
});
it("never keeps cancelled or truncated drafts", async () => {
  const controller = new AbortController();
  const generate = vi.fn<typeof reply>(async (r) => {
    r.emit("Partial");
    return { truncated: true } as Awaited<ReturnType<typeof reply>>;
  });
  await expect(
    codeCall("m", "plan", input, controller.signal, generate),
  ).rejects.toThrow("early");
  controller.abort();
  await expect(
    codeCall("m", "plan", input, controller.signal, generate),
  ).rejects.toThrow("Stopped");
  expect(generate).toHaveBeenCalledTimes(1);
});
