import { test, expect, vi, beforeEach } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { speechFlow } from "../src/lib/utils/speechFlow";
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
beforeEach(() => {
  vi.mocked(invoke).mockReset().mockResolvedValue(undefined);
});

test("cancelling before queued speech starts cannot open a new voice stream", async () => {
  const play = vi.fn();
  const flow = speechFlow(play, vi.fn());
  flow.push("One. Two. ");
  await flow.finish(true);
  expect(invoke).not.toHaveBeenCalled();
  expect(play).not.toHaveBeenCalled();
});
test("failed append reports once and closes the stream without flushing subsequent queued text", async () => {
  const error = vi.fn();
  vi.mocked(invoke)
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(Error("offline"));
  const flow = speechFlow(async () => {}, error);
  flow.push("One. Two. Three.");
  await Promise.all([flow.finish(), flow.finish()]);
  flow.push("Late. ");
  expect(error).toHaveBeenCalledTimes(1);
  expect(
    vi
      .mocked(invoke)
      .mock.calls.map(([cmd, args]) => [
        cmd,
        (args as { text: string | null })?.text,
      ]),
  ).toEqual([
    ["speech_begin", undefined],
    ["speech_append", "One."],
    ["speech_append", null],
  ]);
});
test("an interrupted replay ignores buffered text after the playback starts", async () => {
  const playback = vi.fn(async () => {
    await Promise.resolve();
  });
  const flow = speechFlow(playback, vi.fn());
  flow.push("First. Later.");
  await vi.waitFor(() => expect(playback).toHaveBeenCalledOnce());
  await flow.finish(true);
  expect(JSON.stringify(vi.mocked(invoke).mock.calls)).not.toContain("Later");
});

test("late replay errors do not restart failed playback for subsequent sentences", async () => {
  const error = vi.fn();
  const play = vi.fn(async () => {
    throw Error("missing speaker");
  });
  const flow = speechFlow(play, error);
  flow.push("One. Two. Three.");
  await flow.finish();
  expect(error).toHaveBeenCalledOnce();
  expect(play).toHaveBeenCalledOnce();
  expect(JSON.stringify(vi.mocked(invoke).mock.calls)).not.toContain("Three.");
});
