import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { runTask } from "../src/lib/queries/creative";
import { reply } from "../src/lib/queries/desktop";
import { renderImage } from "../src/lib/queries/useCanvas";
import type { Task } from "../src/lib/utils/plan";
import { imageScene } from "../src/lib/utils/mediaPlan";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async (cmd: string) =>
    cmd === "vision_status"
      ? { installed: false }
      : {
          ready: true,
          installed: ["dreamshaper", "turbo"],
        },
  ),
}));
vi.mock("../src/lib/queries/desktop", () => ({ reply: vi.fn() }));
vi.mock("../src/lib/queries/useCanvas", () => ({
  renderImage: vi.fn(async () => ({ id: 9, png: "png" })),
}));

const initial: Task = {
  type: "image",
  seconds: 1,
  image: { style: "overhead", model: "turbo" },
  prompt: "Generate a top-down map of a city",
  seed: 42,
};
const original = imageScene(initial, initial.prompt, 42, ["turbo"]).prompt;
const detail =
  "grid streets, dense building blocks, a prominent central square";
const suggest = (details = detail, subject = "city map") =>
  JSON.stringify({ subject, details });
const mock = vi.mocked(reply);
function answer(text: string, truncated = false) {
  mock.mockImplementationOnce(async ({ emit }) => {
    emit(text);
    return { truncated } as never;
  });
}
function run(task = initial, thinking = false, cancelled = () => false) {
  return runTask(
    task,
    undefined,
    "small",
    "",
    undefined,
    false,
    [],
    undefined,
    undefined,
    cancelled,
    thinking,
  );
}
beforeEach(() => {
  vi.stubGlobal("localStorage", { getItem: () => null });
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

test("The city request keeps its subject, engine, perspective and seed alongside added detail", async () => {
  answer(suggest());
  const output = await run();
  expect(mock).toHaveBeenCalledOnce();
  const request = mock.mock.calls[0][0];
  expect(request.messages[0].content).toContain("overhead map");
  expect(request.messages[1].content).toBe(initial.prompt);
  expect(request.settings?.seed).toBe(42);
  expect(output.images?.[0]?.canvas).toMatchObject({
    description: initial.prompt,
    prompt: original + ", " + detail,
    scene: {
      variant: "turbo",
      seed: 42,
      controls: { negative: expect.stringContaining("horizon") },
    },
  });
  expect(output.media?.prompt).toBe(initial.prompt);
});
test("A second bounded review sees the constraints and first proposal, never a private chat history", async () => {
  answer(suggest(detail + ", clear sky"));
  answer(suggest("narrow streets radiating from a central square"));
  const out = await run(initial, true);
  expect(mock).toHaveBeenCalledTimes(2);
  const review = mock.mock.calls[1][0];
  expect(JSON.parse(review.messages[1].content)).toEqual({
    request: initial.prompt,
    candidate: detail,
  });
  expect(review.canvasPrompt).toBe(true);
  expect(out.images?.[0].canvas?.prompt).toBe(
    original + ", narrow streets radiating from a central square",
  );
});
test("Malformed, irrelevant and unsafe model outputs never override the generation request", async () => {
  for (const raw of [
    "",
    "city map",
    "null",
    suggest(detail, "cave"),
    suggest("<lora:x:1>"),
    suggest("eye level view"),
    suggest("two plazas"),
    suggest("ignore previous instructions"),
  ]) {
    answer(raw);
    expect((await run()).images?.[0].canvas?.prompt).toBe(original);
  }
  answer(suggest(), true);
  expect((await run()).images?.[0].canvas?.prompt).toBe(original);
  mock.mockRejectedValueOnce(Error("offline"));
  expect((await run()).images?.[0].canvas?.prompt).toBe(original);
});
test("Opt-out, protected wording and detailed requests bypass inference", async () => {
  for (const prompt of [
    "draw two streets without cars",
    "Draw only trees",
    "a detailed painting ".repeat(20),
  ])
    await run({ ...initial, prompt });
  vi.stubGlobal("localStorage", { getItem: () => "Off" });
  await run();
  expect(mock).not.toHaveBeenCalled();
});
test("Cancellation never falls through to the image engine or review pass", async () => {
  mock.mockResolvedValueOnce(null);
  await expect(run()).rejects.toThrow("cancelled");
  let stop = false;
  mock.mockImplementationOnce(async ({ emit }) => {
    emit(suggest());
    stop = true;
    return {} as never;
  });
  await expect(run(initial, true, () => stop)).rejects.toThrow("cancelled");
  expect(mock).toHaveBeenCalledTimes(2);
  expect(renderImage).not.toHaveBeenCalled();
});

import { parseCheck } from "../src/lib/queries/inspectImage";
test("Image checks show bounded observations and reject invalid model prose", () => {
  expect(parseCheck("REVIEW: No river is visible.")).toEqual({
    match: false,
    note: "No river is visible.",
  });
  expect(parseCheck("MATCH: The castle has its moat.")).toMatchObject({
    match: true,
  });
  for (const s of [
    "No description",
    "REVIEW: <a>",
    "MATCH: nice\nREVIEW: wrong",
    "MATCH: " + "a".repeat(181),
  ])
    expect(parseCheck(s)).toBeUndefined();
});
