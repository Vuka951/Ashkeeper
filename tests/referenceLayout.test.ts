import { test, expect } from "vitest";
import { referenceLayout } from "../src/lib/utils/referenceLayout";
test("Reference sheets respect explicit order and placement on a conflicting canvas", () => {
  expect(referenceLayout(512, 768, 3, "triptych, side by side")).toEqual([
    { x: 0, y: 0, w: 171, h: 768 },
    { x: 171, y: 0, w: 170, h: 768 },
    { x: 341, y: 0, w: 171, h: 768 },
  ]);
  expect(referenceLayout(768, 512, 2, "stacked from top to bottom")).toEqual([
    { x: 0, y: 0, w: 768, h: 256 },
    { x: 0, y: 256, w: 768, h: 256 },
  ]);
  expect(referenceLayout(512, 512, 3, "grid")[2]).toEqual({
    x: 0,
    y: 256,
    w: 512,
    h: 256,
  });
  expect(() => referenceLayout(512, 512, 5, "")).toThrow();
});
test("All panel plans tile the canvas without any empty quadrant, overlap or clipped edge", () => {
  for (const [w, h] of [
    [15, 23],
    [31, 17],
    [21, 21],
  ])
    for (const count of [1, 2, 3, 4])
      for (const request of ["", "2x2 grid", "side-by-side", "stacked"]) {
        const hits = new Uint8Array(w * h);
        for (const box of referenceLayout(w, h, count, request)) {
          for (let y = box.y; y < box.y + box.h; y++)
            for (let x = box.x; x < box.x + box.w; x++) hits[y * w + x]++;
        }
        expect(hits.every((v) => v === 1)).toBe(true);
      }
});

import { vi } from "vitest";
import { runTask } from "../src/lib/queries/creative";
vi.mock("@tauri-apps/api/core", () => ({
  Channel: class {},
  invoke: vi.fn(async (cmd) => {
    if (cmd === "canvas_status") return { ready: true, installed: ["turbo"] };
    throw Error("Unexpected " + cmd);
  }),
}));
test("Cancellation while loading the first source skips later images, decoding and the renderer", async () => {
  let stopped = false;
  const read = vi.fn(async () => {
    stopped = true;
    return "image";
  });
  await expect(
    runTask(
      {
        type: "image",
        edit: true,
        seconds: 1,
        imageId: "a",
        additionalImageIds: ["b"],
        prompt: "stacked",
      },
      undefined,
      undefined,
      "",
      read,
      false,
      [],
      undefined,
      undefined,
      () => stopped,
    ),
  ).rejects.toThrow("cancelled");
  expect(read).toHaveBeenCalledOnce();
});
