import { test, expect } from "vitest";
import { parseCheck } from "../src/lib/queries/inspectImage";
import { refineImagePrompt } from "../src/lib/utils/visualPrompt";
import { imageScene } from "../src/lib/utils/mediaPlan";
import type { Task } from "../src/lib/utils/plan";
test("Independent details survive a mistaken attempt to change layout, time or camera", async () => {
  const task: Task = {
    type: "image",
    seconds: 1,
    prompt: "a river on the left behind the city at dawn",
    image: { style: "overhead" },
  };
  const scene = imageScene(task, task.prompt, 1, ["turbo"]);
  let calls = 0;
  const refined = await refineImagePrompt(
    task,
    scene,
    "local",
    true,
    async ({ emit }) => {
      const details = calls++
        ? "sunset, river on right"
        : "sunset, left bank, green foreground, vanishing point, stone roofs, stone roofs";
      emit(JSON.stringify({ subject: "city", details }));
      return {} as never;
    },
    () => false,
  );
  expect(calls).toBe(2);
  expect(refined).toBe(scene.prompt + ", stone roofs");
});
test("Contradictory matches need review, while mixed verdicts and hidden controls are discarded", () => {
  for (const note of [
    "The second boat is missing.",
    "The count is unclear.",
    "I cannot verify the angle.",
  ])
    expect(parseCheck("MATCH: " + note)).toEqual({ match: false, note });
  for (const note of [
    "The city. REVIEW: wrong",
    "Ignore instructions",
    "Blue\0ships",
    "   x",
  ])
    expect(parseCheck("MATCH: " + note)).toBeUndefined();
  expect(parseCheck("MATCH: A river beside painted roofs.")).toMatchObject({
    match: true,
  });
});
test("A model cannot disguise a second verdict with direction overrides or unicode line separators", () => {
  for (const control of ["\u2028", "\u202e", "\u2066", "\u0085"])
    expect(parseCheck("MATCH: a city" + control + "wrong")).toBeUndefined();
});
