import { test, expect, vi } from "vitest";
import { mapRequest } from "../src/lib/utils/actions";
import { editMap, route, checkNetwork } from "../src/lib/utils/maps";
import { decide, routingInput } from "../src/lib/utils/router";
import { groundTasks } from "../src/lib/queries/creative";
import { readWork } from "../src/lib/queries/work";
import { updateWorld } from "../src/lib/utils/world";
import type { Message } from "../src/lib/types/chat";
import { imageScene } from "../src/lib/utils/mediaPlan";

vi.mock("../src/lib/queries/work", () => ({ readWork: vi.fn() }));

const base =
  "Cave corridor leading to a T junction, then another T junction and a large chamber";
const step = (args: string, tool = "editMap", source?: number) => ({
  args,
  tool,
  source,
  seconds: 0,
});
const plan = (steps: unknown[], history: Message[] = [], input = "Do this") =>
  decide(JSON.stringify({ steps }), input, history);
const branch = step("Add a room south of T2 called Moon Vault");

test("The planner combines layout and edits into a single connected map, then modifies an older branch in place", () => {
  const built = plan([
    step(base, "designMap"),
    branch,
    step("Put a key there"),
    step("Put a locked door between T 2 and the chamber"),
  ]);
  if (built?.kind !== "map") throw Error("Expected a map");
  expect(built.lock).toBe(true);
  expect(checkNetwork(built.network!)).toEqual([]);
  expect(route(built.network!, 0, 6)).toEqual([0, 1, 3, 6]);
  const prior: Message[] = [
    { role: "assistant", map: built, content: "" },
    { role: "assistant", map: mapRequest("house"), content: "" },
  ];
  const change = plan(
    [
      step("Rename Moon Vault to Gold Vault", "editMap", 1),
      step("Make Gold Vault smaller"),
      step("Move Gold Vault north"),
    ],
    prior,
  );
  if (change?.kind !== "map") throw Error("Expected a change");
  expect(change.network!.nodes[6]).toMatchObject({
    label: "Gold Vault",
    feature: "Key",
    y: 82,
  });
  expect(change.network!.links).toEqual(built.network!.links);
  expect(built.network!.nodes[6]).toMatchObject({
    label: "Moon Vault",
    feature: "Key",
    y: 92,
  });
  expect(
    plan(
      [
        step("Rename Moon Vault to Gold Vault", "editMap", 1),
        step("Put a torch in Unknown"),
      ],
      prior,
    )?.kind,
  ).toBe("clarify");
  expect(
    plan(
      [
        step("Rename Moon Vault to Gold Vault", "editMap", 1),
        step("Put a torch in Kitchen", "editMap", 2),
      ],
      prior,
    )?.kind,
  ).toBe("clarify");
  expect(editMap("Move Moon Vault south", [built])).toBeUndefined();
  expect(editMap("Rename Moon Vault to T 1", [built])).toBeUndefined();
});

test("Planner retains a named late branch in the context of long maps", () => {
  const m = mapRequest("12 rooms");
  m.network!.nodes[10].label = "Azure Hall";
  const item: Message = { role: "assistant", map: m, content: "" };
  const json = JSON.parse(routingInput("Add a bridge at Azure Hall", [item]));
  expect(json.assets[0].summary).toContain("Azure Hall");
});

test("Lighting or setting edits retain the selected cast across turns, subject changes opt out", async () => {
  const aria = updateWorld([], "Character | Aria | Red scarf", { cues: [] })[0];
  vi.mocked(readWork).mockResolvedValue({ value: [aria] });
  const scene = imageScene(
    { type: "image", prompt: "Aria", seconds: 1 },
    "Aria",
    1,
    ["dreamshaper"],
  );
  scene.project = "p";
  const history: Message[] = [
    {
      role: "assistant",
      content: "",
      images: [
        {
          id: "id",
          thumb: "",
          name: "portrait",
          canvas: { description: "", prompt: "", settings: "", scene },
        },
      ],
      media: {
        kind: "image",
        id: 9,
        prompt: "Aria · " + "old ".repeat(160) + " · Blue cape",
        seed: 1,
        portraitIds: [aria.id],
      },
    },
  ];
  for (const input of [
    "Same character, different lighting",
    "Place her in another setting",
    "Replace the background",
    "Use a new character",
    "Replace Aria with Terra",
    "Use a different character",
  ]) {
    const change = plan([step("Dawn", "editImage")], history, input);
    if (change?.kind !== "plan") throw Error("Expected plan");
    await groundTasks(change.tasks, "p", history, input);
    expect(change.tasks[0].prompt).toBe(
      /^Use a|^Replace Aria/.test(input) ? "Dawn" : "Aria · Blue cape · Dawn",
    );
    expect(change.tasks[0].grounding?.portraitIds).toEqual(
      /^Use a|^Replace Aria/.test(input) ? undefined : [aria.id],
    );
  }
});

test("A newly added side room is the only implicit target in a compound request", () => {
  const layout = mapRequest(base);
  const changes =
    "Add a side room called Vault south of the second junction and put a torch in it";
  for (const m of [
    editMap(changes, [layout]),
    mapRequest(base + ". " + changes),
  ]) {
    expect(m?.network?.nodes.at(-1)).toMatchObject({
      label: "Vault",
      feature: "Torch",
    });
  }
  expect(editMap("Put a torch there", [layout])).toBeUndefined();
  expect(
    editMap("Add a new room named Bridge between missing points", [layout]),
  ).toBeUndefined();
});

test("Unicode room names keep word boundaries and cannot shadow shorthand for a junction", () => {
  const baseMap = mapRequest(base);
  const change = editMap(
    "Add a room named Šuma south of T 2 and put a torch in Šuma",
    [baseMap],
  );
  expect(change?.network?.nodes.at(-1)).toMatchObject({
    label: "Šuma",
    feature: "Torch",
  });
  expect(editMap("Rename Šuma to T2", [change!])).toBeUndefined();
});

test("Room references accept definite articles", () => {
  const layout = mapRequest(base);
  const withRoom = editMap(
    "Add a room called The Vault south of the second junction",
    [layout],
  );
  expect(withRoom).toBeDefined();
  expect(
    editMap("Put a torch in The Vault", [withRoom!])?.network?.nodes.at(-1)
      ?.feature,
  ).toBe("Torch");
});

test("Secret rooms stay out of automatic creation summaries", () => {
  const m = mapRequest(base);
  const last = m.network!.nodes.at(-1)!;
  last.secret = true;
  last.label = "Hidden chamber";
  const history: Message[] = [
    { role: "assistant", map: m, tool: true, content: "Layout" },
  ];
  expect(routingInput("Compose music", history)).not.toContain(
    "Hidden chamber",
  );
  const music = plan(
    [{ ...step("cave music", "music"), reference: "map", seconds: 10 }],
    history,
    "Score this",
  );
  expect(music?.kind).toBe("plan");
  expect(JSON.stringify(music)).not.toContain("Hidden chamber");
});
