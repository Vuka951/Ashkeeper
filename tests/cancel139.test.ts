import { beforeEach, expect, test, vi } from "vitest";
import { runTask } from "../src/lib/queries/creative";
import { invoke } from "@tauri-apps/api/core";
vi.mock("@tauri-apps/api/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tauri-apps/api/core")>()),
  invoke: vi.fn(),
}));
beforeEach(() => vi.resetAllMocks());
const job = { type: "project" as const, seconds: 1, prompt: "Quest" };
test("stop during project lookup prevents a late save", async () => {
  let cancelled = false;
  vi.mocked(invoke).mockImplementation(async () => {
    cancelled = true;
    return [];
  });
  await expect(
    runTask(
      job,
      undefined,
      undefined,
      "",
      undefined,
      false,
      [],
      undefined,
      undefined,
      () => cancelled,
    ),
  ).rejects.toThrow("Stopped");
  expect(invoke).toHaveBeenCalledTimes(1);
});
test("stop during engine readiness prevents a song render", async () => {
  let cancelled = false;
  vi.mocked(invoke).mockImplementation(async () => {
    cancelled = true;
    return true;
  });
  await expect(
    runTask(
      { ...job, type: "song", lyrics: "example", seconds: 20 },
      undefined,
      undefined,
      "",
      undefined,
      false,
      [],
      undefined,
      undefined,
      () => cancelled,
    ),
  ).rejects.toThrow("Stopped");
  expect(invoke).toHaveBeenCalledTimes(1);
});
