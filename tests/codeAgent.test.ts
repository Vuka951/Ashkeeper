import { expect, it, vi } from "vitest";
import {
  assessCode,
  repairDiagnostic,
  proposeCode,
  codeCall,
  type Brief,
} from "../src/lib/queries/codeAgent";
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

const file = {
  name: "math.ts",
  text: "function add(a,b){\n  return a - b;\n}",
};
const good = JSON.stringify({
  edits: [{ line: 2, before: "  return a - b;", after: "  return a + b;" }],
});
it("repairs once with a bounded diagnostic and no discarded text", async () => {
  const signal = new AbortController().signal;
  const repair = vi.fn();
  const calls: string[] = [];
  const generate: typeof reply = async (r) => {
    calls.push(r.messages[1].content);
    r.emit(calls.length === 1 ? "discard this" : good);
    return { truncated: false } as Awaited<ReturnType<typeof reply>>;
  };
  const result = await proposeCode("m", file, input, signal, repair, generate);
  expect(result[0].line).toBe(2);
  expect(repair).toHaveBeenCalledTimes(1);
  expect(calls[1]).toContain("correction");
  expect(calls[1]).not.toContain("discard this");
});
it("does not retry after cancellation, load errors or a second validation failure", async () => {
  const controller = new AbortController();
  const generate = vi.fn<typeof reply>(async (r) => {
    r.emit("bad");
    return { truncated: false } as Awaited<ReturnType<typeof reply>>;
  });
  await expect(
    proposeCode("m", file, input, controller.signal, vi.fn(), generate),
  ).rejects.toThrow("JSON");
  expect(generate).toHaveBeenCalledTimes(2);
  generate.mockRejectedValueOnce(Error("offline"));
  await expect(
    proposeCode("m", file, input, controller.signal, vi.fn(), generate),
  ).rejects.toThrow("offline");
  expect(generate).toHaveBeenCalledTimes(3);
  await expect(
    proposeCode(
      "m",
      file,
      input,
      controller.signal,
      () => controller.abort(),
      generate,
    ),
  ).rejects.toThrow("Stopped");
  expect(generate).toHaveBeenCalledTimes(4);
});

it("reviews a validated proposal and skips oversized or invalid candidates", async () => {
  const signal = new AbortController().signal;
  const candidate = JSON.parse(good).edits;
  const generate = vi.fn<typeof reply>(async (r) => {
    expect(JSON.parse(r.messages[1].content).candidate).toEqual(candidate);
    r.emit("Try 2 + 3.");
    return { truncated: false } as Awaited<ReturnType<typeof reply>>;
  });
  expect(
    await assessCode("m", file, input, candidate, signal, generate),
  ).toContain("Try");
  await expect(
    assessCode(
      "m",
      file,
      input,
      [{ ...candidate[0], after: "x".repeat(2000) }],
      signal,
      generate,
    ),
  ).rejects.toThrow("too large");
  await expect(
    assessCode(
      "m",
      file,
      input,
      [{ ...candidate[0], before: "stale" }],
      signal,
      generate,
    ),
  ).rejects.toThrow("changed");
  expect(generate).toHaveBeenCalledTimes(1);
});
it("rejects off-window model review and oversized streams", async () => {
  const signal = new AbortController().signal;
  const generate = vi.fn<typeof reply>(async (r) => {
    r.emit("a".repeat(11999));
    r.emit("b".repeat(20000));
    return { truncated: false } as Awaited<ReturnType<typeof reply>>;
  });
  await expect(
    assessCode(
      "m",
      file,
      input,
      [{ line: 3, before: "}", after: "} // end" }],
      signal,
      generate,
    ),
  ).rejects.toThrow("displayed");
  expect(generate).not.toHaveBeenCalled();
  await expect(codeCall("m", "plan", input, signal, generate)).rejects.toThrow(
    "early",
  );
});
it("uses a single repair attempt with the requested diagnostic and no stale edits or plan", async () => {
  const signal = new AbortController().signal;
  const generate = vi.fn<typeof reply>(async (r) => {
    const request = JSON.parse(r.messages[1].content);
    expect(request.correction).toContain("add(2, 3) = 5");
    expect(request.candidate).toBeUndefined();
    expect(request.draftPlan).toBeUndefined();
    r.emit("bad");
    return { truncated: false } as Awaited<ReturnType<typeof reply>>;
  });
  const draft = {
    ...input,
    draftPlan: "old plan",
    candidate: JSON.parse(good).edits,
  };
  await expect(
    repairDiagnostic(
      "m",
      file,
      draft,
      "Calculated 1. Check: add(2, 3) = 5",
      signal,
      generate,
    ),
  ).rejects.toThrow("JSON");
  await expect(
    repairDiagnostic("m", file, draft, "a".repeat(321), signal, generate),
  ).rejects.toThrow("shorter");
  expect(generate).toHaveBeenCalledTimes(1);
});
