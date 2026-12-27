import { expect, it, vi } from "vitest";
import { eligibleTurns, memoryDraft } from "../src/lib/queries/intelligence";
import type { reply } from "../src/lib/queries/desktop";
import type { Message } from "../src/lib/types/chat";
const q: Message = { role: "user", content: "I prefer tea." };
const a: Message = { role: "assistant", content: "Which tea?" };
it("sends approved user text only for suggestions and excludes incomplete or attached turns", async () => {
  const history = [
    q,
    a,
    { ...q, file: "confidential" },
    a,
    q,
    { ...a, stopped: true },
    { ...q, ignoreMemory: true },
    a,
    q,
    { ...a, tool: true },
  ];
  expect(eligibleTurns(history)).toHaveLength(1);
  const generate: typeof reply = async (r) => {
    expect(r.settings).not.toHaveProperty("instructions");
    expect(JSON.parse(r.messages[1].content)).toEqual({
      prior: "",
      recent: [{ user: q.content }],
    });
    r.emit(q.content);
    return { truncated: false } as Awaited<ReturnType<typeof reply>>;
  };
  expect(
    await memoryDraft("m", history, "suggest", "private", undefined, generate),
  ).toBe(q.content);
});
it("rejects cancelled, oversized or truncated drafts without committing a partial summary", async () => {
  const controller = new AbortController();
  const generate = vi.fn<typeof reply>(async (r) => {
    r.emit("Partial");
    return { truncated: true } as Awaited<ReturnType<typeof reply>>;
  });
  await expect(
    memoryDraft("m", [q, a], "summary", "", undefined, generate),
  ).rejects.toThrow("incomplete");
  generate.mockImplementationOnce(async (r) => {
    r.emit("x".repeat(9000));
    return { truncated: false } as Awaited<ReturnType<typeof reply>>;
  });
  await expect(
    memoryDraft("m", [q, a], "summary", "", undefined, generate),
  ).rejects.toThrow("incomplete");
  controller.abort();
  await expect(
    memoryDraft("m", [q, a], "summary", "", controller.signal, generate),
  ).rejects.toThrow("Stopped");
  expect(generate).toHaveBeenCalledTimes(2);
});
it("accepts only a complete user line and rejects invented, clipped and polarity-reversed suggestions", async () => {
  const generate =
    (text: string): typeof reply =>
    async (r) => {
      r.emit(text);
      return { truncated: false } as Awaited<ReturnType<typeof reply>>;
    };
  const q = {
    role: "user" as const,
    content: "I do not like tea.\nI prefer coffee.",
  };
  const pick = (text: string) =>
    memoryDraft("m", [q, a], "suggest", "", undefined, generate(text));
  expect(await pick('"I prefer coffee."')).toBe("I prefer coffee.");
  for (const bad of ["I like tea.", "like tea.", "Which tea?", "NONE"])
    await expect(pick(bad)).rejects.toThrow();
  await expect(
    memoryDraft(
      "m",
      [{ ...q, content: "x".repeat(900) }, a],
      "suggest",
      "",
      undefined,
      generate("x"),
    ),
  ).rejects.toThrow("short complete");
});
