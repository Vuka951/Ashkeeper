import { test, expect, vi, beforeEach } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { speechFlow } from "../src/lib/utils/speechFlow";
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
beforeEach(() => {
  vi.mocked(invoke).mockReset().mockResolvedValue(undefined);
});
function chunks() {
  return vi
    .mocked(invoke)
    .mock.calls.filter(([cmd]) => cmd === "speech_append")
    .map(([, args]) => (args as { text: string | null }).text);
}
test("a long replay preserves every sentence with fewer native appends", async () => {
  const text = Array.from({ length: 2000 }, (_, i) => "Item " + i + ".").join(
    " ",
  );
  const flow = speechFlow(async () => {}, vi.fn());
  flow.push(text);
  await flow.finish();
  const data = chunks();
  expect(data[0]).toBe("Item 0.");
  expect(data.at(-1)).toBeNull();
  expect(data.length).toBeLessThan(110);
  expect(data.slice(0, -1).join(" ")).toBe(text);
  expect(data.every((c) => !c || c.length <= 320)).toBe(true);
});
test("cancellation during protected stream startup never plays or emits queued content", async () => {
  let release!: () => void;
  vi.mocked(invoke).mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      }),
  );
  const play = vi.fn();
  const flow = speechFlow(play, vi.fn());
  flow.push("First. Second. Third. ");
  await Promise.resolve();
  const complete = flow.finish(true);
  release();
  await complete;
  expect(play).not.toHaveBeenCalled();
  expect(chunks()).toEqual([null]);
});
