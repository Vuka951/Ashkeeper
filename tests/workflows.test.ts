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
