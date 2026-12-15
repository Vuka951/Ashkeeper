import { test, expect, vi } from "vitest";
import { runWorkflow } from "../src/lib/queries/workflow";
import { reply } from "../src/lib/queries/desktop";
vi.mock("../src/lib/queries/desktop", () => ({ reply: vi.fn() }));
const flow = {
  id: "test",
  name: "test",
  steps: [
    { name: "first", instruction: "Do one" },
    { name: "second", instruction: "Do two" },
  ],
};
test("only the prior answer moves forward", async () => {
  const call = vi.mocked(reply).mockReset();
  call.mockImplementation(async ({ emit }) => {
    emit("step " + call.mock.calls.length);
    return true;
  });
  const answer = await runWorkflow({
    model: "local",
    flow,
    input: "hello",
    signal: new AbortController().signal,
    onChange: () => {},
  });
  expect(answer).toBe("step 2");
  const second = call.mock.calls[1][0].messages;
  expect(second[0].content).toContain("Do two");
  expect(second.at(-1)?.content).toBe("step 1");
  expect(JSON.stringify(second)).not.toContain("hello");
});
test("cancelling while a reply finishes stops the next step", async () => {
  const controller = new AbortController();
  const call = vi.mocked(reply).mockReset();
  call.mockImplementation(async ({ emit }) => {
    emit("partial");
    controller.abort();
    return true;
  });
  const answer = await runWorkflow({
    model: "local",
    flow,
    input: "hello",
    signal: controller.signal,
    onChange: () => {},
  });
  expect(answer).toBeUndefined();
  expect(call).toHaveBeenCalledTimes(1);
});

test("file steps count toward the limit and stay outside the model prompt", async () => {
  const call = vi.mocked(reply).mockReset();
  call.mockImplementation(async ({ emit }) => {
    emit("Draft");
    return true;
  });
  const file = {
    kind: "append" as const,
    value: "Private.md",
    text: "{input}",
  };
  const options = {
    model: "local",
    input: "Write a sentence",
    signal: new AbortController().signal,
    onChange: () => {},
  };
  expect(
    await runWorkflow({
      ...options,
      flow: { ...flow, steps: [flow.steps[0]], files: [file] },
    }),
  ).toBe("Draft");
  expect(JSON.stringify(call.mock.calls[0][0].messages)).not.toContain(
    "Private.md",
  );
  await expect(
    runWorkflow({ ...options, flow: { ...flow, files: Array(4).fill(file) } }),
  ).rejects.toThrow("five steps");
  expect(call).toHaveBeenCalledTimes(1);
});
