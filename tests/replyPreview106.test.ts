import { afterEach, expect, test, vi } from "vitest";
import { replyPreview } from "../src/lib/utils/replyPreview";

afterEach(() => vi.unstubAllGlobals());
function frames() {
  const calls: FrameRequestCallback[] = [];
  vi.stubGlobal(
    "requestAnimationFrame",
    (fn: FrameRequestCallback) => calls.push(fn) - 1,
  );
  const cancel = vi.fn();
  vi.stubGlobal("cancelAnimationFrame", cancel);
  return { calls, cancel };
}

test("A stream updates its parent once, then publishes at most once per paint", () => {
  const { calls } = frames();
  const parent = vi.fn();
  let content = "Prior answer";
  const display = replyPreview(
    () => content,
    parent,
    () => false,
  );
  for (let i = 0; i < 100; i++) {
    content += ".";
    display.schedule();
  }
  expect(calls).toHaveLength(1);
  expect(parent).not.toHaveBeenCalled();
  calls[0](1);
  expect(display.store.getSnapshot()).toBe(content);
  const render = vi.fn();
  const unsubscribe = display.store.subscribe(render);
  for (let i = 1; i <= 100; i++) {
    content += String(i);
    display.schedule();
    display.schedule();
    calls[i](i);
  }
  expect(calls).toHaveLength(101);
  expect(parent).toHaveBeenCalledOnce();
  expect(render).toHaveBeenCalledTimes(100);
  unsubscribe();
  content += " Last";
  display.schedule();
  calls[101](102);
  expect(render).toHaveBeenCalledTimes(100);
  expect(display.store.getSnapshot()).toBe(content);
});

test("Closing before first paint cannot publish a stale answer, including frame handle zero", () => {
  const { calls, cancel } = frames();
  const first = vi.fn();
  const display = replyPreview(
    () => "old",
    first,
    () => false,
  );
  display.schedule();
  display.close();
  display.close();
  display.schedule();
  calls[0](0);
  expect(cancel).toHaveBeenCalledWith(0);
  expect(cancel).toHaveBeenCalledOnce();
  expect(calls).toHaveLength(1);
  expect(first).not.toHaveBeenCalled();
  expect(display.store.getSnapshot()).toBe("");
});

test("Cancellation between scheduling and painting preserves the last visible text", () => {
  const { calls } = frames();
  let cancelled = false;
  let content = "first";
  const display = replyPreview(
    () => content,
    vi.fn(),
    () => cancelled,
  );
  display.schedule();
  calls[0](0);
  content += " late";
  display.schedule();
  cancelled = true;
  calls[1](1);
  expect(display.store.getSnapshot()).toBe("first");
});
