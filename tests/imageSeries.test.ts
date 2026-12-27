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

import {
  editSettings,
  followupSettings,
  mediaSettings,
} from "../src/lib/utils/mediaPlan";
import { validCanvasSize } from "../src/lib/utils/canvasSize";
const source = {
  ...imageScene({ ...task, engine: "sd15-fern" }, task.prompt, 42, [], models),
  controls: { size: [896, 448] as [number, number] },
};
test("Single-image edits keep the original checkpoint, custom size and requested seed without defeating explicit controls", () => {
  const inherited = followupSettings(
    source,
    { image: { frame: "tall", model: "turbo" } },
    "same style, layout and original seed, same framing",
  );
  expect(inherited.seed).toBe(42);
  const edit = { ...task, ...inherited, edit: true };
  expect(imageScene(edit, task.prompt, 42, ["turbo"], models)).toMatchObject({
    checkpoint: "sd15-fern",
    controls: { size: [896, 448] },
  });
  expect(
    imageScene({ ...edit, engine: "turbo" }, task.prompt, 42, ["turbo"], models)
      .variant,
  ).toBe("turbo");
  expect(imageScene(edit, task.prompt, 42, ["turbo"], []).variant).toBe(
    "turbo",
  );
  const changed = followupSettings(
    source,
    { seed: 12, image: { frame: "tall", model: "turbo" } },
    "make this a photograph with seed 12",
  );
  expect(changed.seed).toBe(12);
  expect(
    imageScene(
      { ...task, ...changed, edit: true },
      task.prompt,
      12,
      ["turbo"],
      models,
    ),
  ).toMatchObject({ variant: "turbo", controls: { size: [512, 768] } });
  expect(
    editSettings({ ...source, controls: { landscape: true } }, {}).image?.frame,
  ).toBe("wide");
});
test("Untrusted planner data and invalid sizes cannot set source model or dimensions", () => {
  for (const size of [
    [],
    [512],
    ["512", 512],
    [128, 128],
    [256, 1600],
    [1536, 1536],
    [300, 512],
    [NaN, 512],
    null,
  ])
    expect(validCanvasSize(size)).toBe(false);
  expect(
    mediaSettings(
      "image",
      { image: { sourceModel: "sdxl-oak", sourceSize: [1024, 1024] } },
      "",
    ),
  ).toEqual({ image: {} });
  expect(
    editSettings({ ...source, checkpoint: "sdxl-../../evil" }, {}).image
      ?.sourceModel,
  ).toBeUndefined();
});
test("A missing source checkpoint keeps framing but scales the automatic fallback to the smaller model", () => {
  const original = imageScene(
    { ...task, engine: "sdxl-oak", image: { frame: "tall" } },
    task.prompt,
    8,
    [],
    models,
  );
  const edit = { ...task, ...editSettings(original, {}), edit: true };
  expect(imageScene(edit, task.prompt, 8, ["turbo"], [])).toMatchObject({
    variant: "turbo",
    controls: { size: [512, 768] },
  });
  expect(imageScene(edit, task.prompt, 8, [], models).controls?.size).toEqual([
    832, 1216,
  ]);
});
