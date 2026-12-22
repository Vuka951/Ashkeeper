import { test, expect, vi } from "vitest";
import { mapRequest } from "../src/lib/utils/actions";
import {
  editMap,
  route,
  respectsLayout,
  checkNetwork,
} from "../src/lib/utils/maps";
import { decide, plannerGuide } from "../src/lib/utils/router";
import { layerTiming } from "../src/lib/utils/soundscape";
import { groundTasks, designLayout } from "../src/lib/queries/creative";
import { readWork } from "../src/lib/queries/work";
import { reply } from "../src/lib/queries/desktop";
import { updateWorld } from "../src/lib/utils/world";
import type { Message } from "../src/lib/types/chat";
import { imageScene } from "../src/lib/utils/mediaPlan";

vi.mock("../src/lib/queries/work", () => ({ readWork: vi.fn() }));
vi.mock("../src/lib/queries/desktop", () => ({ reply: vi.fn() }));

const cave = () =>
  mapRequest("A cave corridor with two T junctions and a large chamber");
test("Add a named side branch then place features without shifting the original cave", () => {
  const base = cave();
  const result = editMap(
    "Add a room called Moon Vault south of the second junction and put a chest in Moon Vault",
    [base],
  );
  const net = result!.network!;
  expect(net.nodes[6]).toMatchObject({
    label: "Moon Vault",
    x: 36,
    feature: "Chest",
  });
  expect(net.nodes[6].y).toBeGreaterThan(net.nodes[3].y);
  expect(route(net, 0, 6)).toEqual([0, 1, 3, 6]);
  expect(checkNetwork(net)).toEqual([]);
  expect(net.nodes.slice(0, 6)).toEqual(base.network!.nodes);
  const east = editMap("Add a room east of T 2", [base])!.network!;
  expect(route(east, 3, 5)).toEqual([3, 6, 5]);
  expect(editMap("Add a secret room east of T 2", [base])).toBeUndefined();
  expect(editMap("Add a room north of T 99", [base])).toBeUndefined();
  expect(
    editMap("Add a room named Moon Vault north of T 1", [result!]),
  ).toBeUndefined();
  const initial = mapRequest(
    "Cave with two T junctions and a chamber. Add a room named Vault south of T 2, put a torch in Vault",
  );
  expect(initial.network!.nodes.at(-1)).toMatchObject({
    label: "Vault",
    feature: "Torch",
  });
  expect(initial.lock).toBe(true);
});

test("Invalid and oversimplified designs keep a connected fallback, cancellations propagate", async () => {
  const base = cave(),
    net = base.network!;
  expect(respectsLayout(net, net)).toBe(true);
  expect(respectsLayout({ ...net, links: [...net.links, [1, 0]] })).toBe(false);
  const simple = { nodes: [net.nodes[0], net.nodes[5]], links: [[0, 1]] };
  for (const text of ["broken", JSON.stringify(simple)]) {
    vi.mocked(reply).mockImplementationOnce(async ({ emit }) => {
      emit!(text);
      return {} as never;
    });
    expect((await designLayout("m", "request", base)).network).toEqual(net);
  }
  vi.mocked(reply).mockRejectedValueOnce(Error("Cancelled"));
  await expect(designLayout("m", "request", base)).rejects.toThrow("Cancelled");
});

const plan = (steps: unknown[], history: Message[] = []) => {
  const result = decide(JSON.stringify({ steps }), "A scene", history);
  if (result?.kind !== "plan") throw Error("Expected plan");
  return result.tasks;
};
test("Only a model-selected soundscape expands into coordinated tracks", () => {
  const step = {
    tool: "soundscape",
    args: "Cavern theme | Cave drips | Bat screech",
    seconds: 20,
  };
  for (const size of [2048, 4096])
    expect(plannerGuide(size)).toContain("soundscape");
  const tasks = plan([step]);
  expect(tasks.map((t) => [t.type, t.soundLayer, t.prompt, t.seconds])).toEqual(
    [
      ["music", "Score", "Cavern theme", 20],
      ["sfx", "Ambience", "Cave drips", 20],
      ["sfx", "Cue", "Bat screech", 4],
    ],
  );
  expect(layerTiming("Cue", 4, 20)).toEqual({
    start: 6.4,
    loop: false,
    level: 70,
  });
  expect(layerTiming("Ambience", 20, 20)).toEqual({
    start: 0,
    loop: true,
    level: 30,
  });
  expect(layerTiming(undefined, 5, 20)).toEqual({
    start: 0,
    loop: true,
    level: 80,
  });
  expect(
    plan([{ ...step, tool: "sfx", layerRole: "Cue" }])[0].soundLayer,
  ).toBeUndefined();
  expect(
    plan([
      { tool: "designMap", args: "Cave", seconds: 0 },
      step,
      { tool: "open", args: "studio", seconds: 0 },
    ]).at(-1)?.after,
  ).toBe("studio");
  expect(() => plan([{ ...step, args: "Incomplete" }])).toThrow();
  expect(() => plan([step, step])).toThrow();
  expect(() =>
    plan([
      ...Array(10).fill({ tool: "text", args: "story", seconds: 0 }),
      step,
    ]),
  ).toThrow();
  expect(plan([{ ...step, seconds: 1 }]).every((t) => t.seconds === 1)).toBe(
    true,
  );
});

test("A single older picture keeps current character details and framing while respecting explicit overrides", async () => {
  const aria = updateWorld([], "Character | Aria | Red scarf", { cues: [] })[0];
  aria.description = "Red scarf";
  vi.mocked(readWork).mockResolvedValue({ value: [aria] });
  const scene = imageScene(
    {
      type: "image",
      prompt: "Aria",
      seconds: 1,
      image: { model: "dreamshaper", style: "portrait", frame: "tall" },
    },
    "Aria",
    1,
    ["dreamshaper"],
  );
  scene.project = "dock";
  const original: Message = {
    role: "assistant",
    content: "",
    images: [
      {
        id: "original",
        thumb: "",
        name: "portrait",
        canvas: { description: "", prompt: "", settings: "", scene },
      },
    ],
    media: {
      kind: "image",
      id: 9,
      prompt: "Aria",
      seed: 1,
      portraitIds: [aria.id],
    },
  };
  const history: Message[] = [
    original,
    { role: "assistant", content: "An unrelated question" },
  ];
  const step = {
    tool: "editImage",
    args: "Aria in a forest",
    seconds: 0,
    source: 1,
  };
  const edit = plan([step], history);
  expect(edit[0].image).toMatchObject({
    style: "portrait",
    frame: "tall",
    model: "dreamshaper",
  });
  await groundTasks(
    edit,
    "dock",
    history,
    "Move the first picture into a forest",
  );
  expect(edit[0].grounding?.refs[0].text).toContain("Red scarf");
  expect(
    plan([{ ...step, image: { frame: "wide" } }], history)[0].image?.frame,
  ).toBe("wide");
  for (const [scope, request] of [
    ["dock", "Replace the subject"],
    ["ship", "Change the light"],
  ]) {
    const other = plan([step], history);
    await groundTasks(other, scope, history, request);
    expect(other[0].grounding).toBeUndefined();
  }
});
