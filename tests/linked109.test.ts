import { expect, test } from "vitest";
import { insertBrief, removeStep, type Task } from "../src/lib/utils/plan";
import { decide } from "../src/lib/utils/router";
import { stepContext } from "../src/lib/queries/creative";
import { mapRequest } from "../src/lib/utils/actions";
import type { Message } from "../src/lib/types/chat";

const previous: Message = {
  role: "assistant",
  content: "",
  media: { id: 5, prompt: "old harbor", kind: "image", seed: 8 },
  images: [{ name: "earlier", thumb: "", id: "old" }],
};
const steps = [
  { tool: "image", args: "misty port", seconds: 0 },
  { tool: "music", args: "score", reference: "image", seconds: 10 },
];
test("Cross-media references use the completed step unless a historical source is specified", () => {
  const plan = decide(
    JSON.stringify({ steps }),
    "Draw a misty port and score it",
    [previous],
  );
  if (plan?.kind !== "plan") throw Error("not a plan");
  const task = plan.tasks[1];
  expect(task.fromStep).toBe(0);
  expect(task.prompt).not.toContain("harbor");
  expect(
    stepContext(task, [
      { ...previous, media: { ...previous.media!, prompt: "misty port" } },
    ])?.subject,
  ).toBe("misty port");
  expect(() => stepContext(task, [])).toThrow(/missing/);
  const earlier = decide(
    JSON.stringify({ steps: [steps[0], { ...steps[1], source: 1 }] }),
    "Draw a port and score my first image",
    [previous],
  );
  expect(earlier).toMatchObject({
    kind: "plan",
    tasks: [{}, { prompt: "score · old harbor" }],
  });
});
test("Linked edits use fresh pixels, never a stale chat image", () => {
  const request = decide(
    JSON.stringify({
      steps: [
        steps[0],
        {
          tool: "image",
          args: "the same port in snow",
          reference: "image",
          seconds: 0,
        },
      ],
    }),
    "Draw a misty port and then the same port in snow",
    [],
  );
  if (request?.kind !== "plan") throw Error("expected linked plan");
  const task = request.tasks[1];
  expect(task).toMatchObject({ edit: true, fromStep: 0 });
  expect(() => stepContext(task, [previous])).toThrow(/no longer/);
  expect(
    stepContext(task, [
      { ...previous, images: [{ ...previous.images![0], png: "pixels" }] },
    ])?.png,
  ).toBe("pixels");
});
test("Music follows an illustrated map within a plan and omits hidden details on playable maps", () => {
  const response = decide(
    JSON.stringify({
      steps: [
        { tool: "map", args: "city", seconds: 0 },
        { ...steps[1], reference: "map" },
      ],
    }),
    "Make a city map and score it",
    [],
  );
  if (response?.kind !== "plan") throw Error("expected plan");
  expect(response.tasks[0].type).toBe("image");
  expect(response.tasks[1].fromStep).toBe(0);
  const map = mapRequest("Cave with two T-junctions and a room");
  Object.assign(map.network!.nodes[0], { secret: true, label: "Never reveal" });
  expect(
    stepContext(response.tasks[1], [{ map, content: "" }])?.subject,
  ).not.toContain("Never reveal");
});

test("Plan edits keep referenced outputs stable", () => {
  const base: Task = { type: "image", prompt: "fog", seconds: 1 };
  const source = [base, { ...base, type: "music" as const, fromStep: 0 }];
  expect(removeStep(source, 0)).toBe(source);
  const expanded = [{ ...base, type: "text" as const }, ...insertBrief(source)];
  expect(expanded[2].fromStep).toBe(1);
  expect(removeStep(expanded, 0)).toEqual(source);
  const attached = { ...base, edit: true, imageId: "attached", fromStep: 0 };
  expect(
    stepContext(attached, [
      {
        content: "",
        media: { id: 5, prompt: "harp", kind: "audio", seed: 15 },
      },
    ]),
  ).toMatchObject({ subject: "harp", png: undefined });
});
