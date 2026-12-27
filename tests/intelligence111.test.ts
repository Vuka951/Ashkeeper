import { expect, test } from "vitest";
import { memoryEvidence } from "../src/lib/queries/intelligence";
import type { Message } from "../src/lib/types/chat";
const q: Message = { role: "user", content: "Tea, please" };
const a: Message = { role: "assistant", content: "Black tea?" };
test("recaps and preference suggestions use complete eligible turns", () => {
  const history = [
    q,
    a,
    { ...q, ignoreMemory: true },
    a,
    q,
    { ...a, stopped: true },
    q,
    { ...a, tool: true },
    q,
    { ...a, interrupted: true },
    q,
    { ...a, truncated: true },
    q,
  ];
  expect(memoryEvidence(history)).toBe(
    "user: Tea, please\nassistant: Black tea?",
  );
  expect(memoryEvidence(history, true)).toBe(q.content);
  expect(() => memoryEvidence([q, { ...a, ignoreMemory: true }])).toThrow(
    /completed/,
  );
});
test("long conversations leave room for a previous summary", () => {
  const history = Array(100)
    .fill([
      { ...q, content: "a".repeat(900) },
      { ...a, content: "b".repeat(900) },
    ])
    .flat();
  expect(memoryEvidence(history).length).toBeLessThan(6500);
});
