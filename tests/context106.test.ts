import { expect, test } from "vitest";
import { routingInput, decide } from "../src/lib/utils/router";
import { projectExcerpts, requestedAsset } from "../src/lib/utils/companion";
import { prompt } from "../src/lib/utils/prompt";
import { mapRequest } from "../src/lib/utils/actions";
import type { Message } from "../src/lib/types/chat";

const image = (caption: string, id: string): Message => ({
  role: "assistant",
  tool: true,
  content: "private transcript",
  media: { id: 99, prompt: caption, seed: 3, kind: "image" },
  images: [{ id, name: "private file", thumb: "private image" }],
});
const cave: Message = {
  role: "assistant",
  content: "",
  map: mapRequest("A cave corridor"),
};
const city = image("top-down map of a city", "city");
const plan = (tool: string, args: string, source?: number) =>
  JSON.stringify({ steps: [{ tool, args, source, seconds: 0 }] });

test("An illustrated city gets image edits and scores, while a named dungeon stays editable", () => {
  const history = [cave, city];
  expect(
    decide(plan("editMap", "Add a river"), "Give it a river", history),
  ).toMatchObject({
    kind: "plan",
    tasks: [
      {
        type: "image",
        edit: true,
        imageId: "city",
        image: { style: "overhead" },
        prompt: "top-down map of a city · Add a river",
      },
    ],
  });
  expect(
    decide(
      plan("editMap", "Add a lake"),
      "Add a lake to the first map",
      history,
    ),
  ).toMatchObject({ kind: "map", lake: true });
  expect(
    decide(plan("editMap", "Add a lake"), "Add a lake", [city, cave]),
  ).toMatchObject({ kind: "map", lake: true });
  expect(
    decide(plan("editMap", "Add a river"), "Give it a river", history, true),
  ).toMatchObject({
    kind: "plan",
    tasks: [
      { type: "image", edit: true, imageId: undefined, prompt: "Add a river" },
    ],
  });
  const track = JSON.stringify({
    steps: [{ tool: "music", args: "night", reference: "map", seconds: 20 }],
  });
  expect(decide(track, "Score that map", history)).toMatchObject({
    kind: "plan",
    tasks: [{ prompt: "night · top-down map of a city" }],
  });
});

test("Numbered prior images keep the same source through planning, discussion and edits", () => {
  const prior = [
    image("portrait", "old"),
    { ...city, stopped: true },
    city,
    ...Array.from({ length: 50 }, (_, i) => image("tree " + i, String(i))),
  ];
  const input = "What was the prompt for image #2?";
  const json = routingInput(input, prior);
  expect(JSON.parse(json).assets).toContainEqual({
    source: 2,
    kind: "image",
    summary: "top-down map of a city",
  });
  expect(json).not.toContain("private");
  const question = prompt(prior, input, null, null)[0].content;
  expect(question).toContain("top-down map of a city");
  expect(question).not.toContain("private");
  expect(
    decide(plan("editImage", "at sunset"), "Edit picture 2", prior),
  ).toMatchObject({ tasks: [{ imageId: "city" }] });
  expect(requestedAsset("Make the song 30 seconds longer")).toBeUndefined();
  expect(
    prompt(prior, input, null, { name: "doc", text: "facts" })[0].content,
  ).not.toContain("map of a city");
});

test("A subject far into an old description remains discoverable without raw media", () => {
  const payload = JSON.parse(
    routingInput("Bring back Cassiopeia", [
      image("a long preamble ".repeat(9) + "Cassiopeia by a lake", "old"),
      ...Array(15).fill(city),
    ]),
  );
  expect(payload.assets[0]).toMatchObject({
    source: 1,
    summary: expect.stringContaining("Cassiopeia"),
  });
  expect(payload.assets[0].summary.length).toBeLessThanOrEqual(70);
});
test("A project lookup respects word boundaries and Unicode accents", () => {
  const project = {
    name: "Castle",
    id: "x",
    shelves: [],
    instructions: "",
    canvas: "",
    studio: "",
    prompts: "secret",
    workspace: {
      pages: [
        { id: "a", title: "Art", text: "private" },
        { id: "b", title: "Café", text: "lanterns" },
        { id: "c", title: "notes", text: "cartography" },
      ],
    },
  };
  expect(projectExcerpts(project, "Tell me about cartography")).toEqual([]);
  expect(projectExcerpts(project, "cafe\u0301")).toEqual(["Café · lanterns"]);
  expect(projectExcerpts(project, "art", true)).toEqual(["Art · private"]);
});
test("Direct questions can recover one named earlier result without mixing in unrelated or private results", () => {
  const earlier = image("yellow lighthouse", "old");
  const later = Array(20).fill(city);
  const ask = (prior: Message[]) =>
    prompt(prior, "What was in the earlier lighthouse image?", null, null)[0]
      .content;
  expect(ask([earlier, ...later])).toContain("yellow lighthouse");
  expect(ask([{ ...earlier, ignoreMemory: true }, ...later])).not.toContain(
    "yellow lighthouse",
  );
  expect(
    ask([earlier, image("blue lighthouse", "second"), ...later]),
  ).not.toContain("yellow lighthouse");
});
test("An explicitly numbered illustrated image can be changed even after a later playable map", () => {
  expect(
    decide(
      plan("editMap", "add a small lighthouse"),
      "Add a lighthouse to image 1",
      [city, cave],
    ),
  ).toMatchObject({ kind: "plan", tasks: [{ imageId: "city", edit: true }] });
  expect(
    decide(plan("editMap", "add a lake"), "Add a lake to image 9", [
      city,
      cave,
    ]),
  ).toMatchObject({ kind: "clarify" });
});
test("recent results respect the same memory choice as older named results", () => {
  const messages = prompt(
    [{ ...city, ignoreMemory: true }],
    "What have we made?",
    null,
    null,
  );
  expect(messages[0].content).not.toContain("top-down map of a city");
});
