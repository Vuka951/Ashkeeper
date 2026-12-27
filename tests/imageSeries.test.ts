import { test, expect } from "vitest";
import { canvasSize } from "../src/lib/utils/canvasSize";
import { imageScene } from "../src/lib/utils/mediaPlan";
import type { Task } from "../src/lib/utils/plan";
const task: Task = { type: "image", prompt: "a bird", seconds: 1 };
const models = [
  { id: "sdxl-oak", title: "Oak" },
  { id: "sd15-fern", title: "Fern" },
];
test("Pinned SDXL chat renders share Canvas frame sizes and stay within the native pixel limit", () => {
  for (const frame of ["wide", "square", "tall"] as const) {
    const scene = imageScene(
      { ...task, engine: "sdxl-oak", image: { frame } },
      task.prompt,
      8,
      ["turbo"],
      models,
    );
    const [w, h] = scene.controls!.size!;
    expect([w, h]).toEqual(
      canvasSize(true, {
        landscape: frame === "wide",
        portrait: frame === "tall",
      }),
    );
    expect([w, h]).toEqual(
      frame === "wide"
        ? [1216, 832]
        : frame === "tall"
          ? [832, 1216]
          : [1024, 1024],
    );
    expect(w * h).toBeLessThanOrEqual(1048576);
  }
  expect(canvasSize(true, { size: [640, 768], portrait: true })).toEqual([
    640, 768,
  ]);
});
test("Automatic image selection prefers a lighter installed model and never expands the render budget", () => {
  expect(imageScene(task, task.prompt, 7, [], models).checkpoint).toBe(
    "sd15-fern",
  );
  expect(
    imageScene(task, task.prompt, 7, [], models.slice(0, 1)),
  ).toMatchObject({ checkpoint: "sdxl-oak", controls: { size: [512, 512] } });
  expect(imageScene(task, task.prompt, 7, ["turbo"], models).variant).toBe(
    "turbo",
  );
});
