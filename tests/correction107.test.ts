import { expect, test, vi } from "vitest";
import { decide } from "../src/lib/utils/router";
import { imageScene } from "../src/lib/utils/mediaPlan";
import { refineImagePrompt } from "../src/lib/utils/visualPrompt";
import type { Task } from "../src/lib/utils/plan";
import type { Message } from "../src/lib/types/chat";

const prompt = "Illustrate an overhead city with a river";
const note = "The river appears to be missing.";
const task: Task = {
  type: "image",
  seconds: 1,
  prompt,
  edit: true,
  imageId: "city",
  image: { style: "overhead", frame: "wide", negative: "horizon" },
  correction: { request: prompt, note },
};
const scene = imageScene(task, prompt, 7, ["turbo"]);

test("Fix it plans a bounded positive correction from the check without inserting the review into the render", async () => {
  const local = vi.fn<Parameters<typeof refineImagePrompt>[4]>(
    async ({ emit }) => {
      emit(
        JSON.stringify({
          subject: "city",
          details: "winding blue river through the city center",
        }),
      );
      return {} as never;
    },
  );
  const result = await refineImagePrompt(
    task,
    scene,
    "local",
    true,
    local,
    () => false,
  );
  expect(local).toHaveBeenCalledTimes(2);
  for (const [call] of local.mock.calls) {
    expect(JSON.parse(call.messages[1].content)).toMatchObject({
      request: prompt,
      review: note,
    });
  }
  expect(result).toBe(
    scene.prompt + ", winding blue river through the city center",
  );
  for (const changed of [
    { ...task, prompt: "A rabbit" },
    { ...task, correction: { request: prompt, note: "<untrusted>" } },
    { ...task, edit: true, correction: undefined },
  ])
    expect(
      await refineImagePrompt(
        changed,
        scene,
        "local",
        true,
        local,
        () => false,
      ),
    ).toBe(scene.prompt);
  expect(local).toHaveBeenCalledTimes(2);
});

const history: Message[] = ["city", "other"].map((id) => ({
  role: "assistant",
  content: "",
  images: [
    {
      id,
      name: id,
      thumb: "",
      canvas: {
        description: prompt,
        prompt: scene.prompt,
        settings: scene.model_name,
        scene,
      },
    },
  ],
  media: { kind: "image", prompt, id: 1, seed: 7 },
}));
const follow = (input: string, reference = "image") =>
  decide(
    JSON.stringify({
      steps: [
        {
          tool: "image",
          reference,
          source: 1,
          seconds: 0,
          args: "at twilight",
          image: { style: "photo", frame: "square", model: "dreamshaper" },
        },
      ],
    }),
    input,
    history,
  );
test("The planner's linked image supplies real source pixels and preserves requested style and layout", () => {
  expect(
    follow("Make the first image snowy, same layout and same style"),
  ).toMatchObject({
    tasks: [
      {
        type: "image",
        edit: true,
        imageId: "city",
        image: {
          style: "overhead",
          model: "turbo",
          frame: "wide",
          denoise: 32,
        },
      },
    ],
  });
  expect(
    follow("Same character, but now in a square photograph"),
  ).toMatchObject({
    tasks: [
      {
        type: "image",
        edit: true,
        imageId: "city",
        image: { style: "photo", frame: "square", denoise: 38 },
      },
    ],
  });
  expect(follow("A completely new photo", "")).toMatchObject({
    tasks: [{ edit: false, imageId: undefined }],
  });
});
