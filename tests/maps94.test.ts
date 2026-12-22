import { test, expect, vi } from "vitest";
import { mapRequest } from "../src/lib/utils/actions";
import { editMap, route, validNetwork } from "../src/lib/utils/maps";
import { battlemap, validateTabletop } from "../src/lib/utils/mapPack";
import { playerTabletop } from "../src/components/canvas/floorPack";
import { updateWorld, visualGrounding } from "../src/lib/utils/world";
import type { Task } from "../src/lib/utils/plan";
import type { Message } from "../src/lib/types/chat";
import { groundTasks, runTask } from "../src/lib/queries/creative";
import { readWork } from "../src/lib/queries/work";

vi.mock("../src/lib/queries/work", () => ({ readWork: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({
  Channel: class {},
  invoke: vi.fn(async (cmd: string) => {
    if (cmd === "canvas_status")
      return { ready: true, installed: ["dreamshaper"] };
    if (cmd === "render_image") return { id: 42, png: "png" };
    throw Error("Unexpected command");
  }),
}));

const cave = () => mapRequest("A cave with two T junctions and a big room");

test("Consecutive edits keep the connected route and restore it after removing a door", () => {
  const base = cave();
  const added = editMap(
    "Could you please put a door between T 1 and T 2, then lock the door. Put a key in the chamber.",
    [base],
  )!;
  expect(added.network!.nodes[6].feature).toBe("Locked door");
  expect(editMap("Connect T 1 to T 2", [added])).toBeUndefined();
  const moved = editMap(
    "Move the key from the chamber to T 1 then unlock the door",
    [added],
  )!;
  expect(moved.network!.nodes[1].feature).toBe("Key");
  expect(added.network!.nodes[5].feature).toBe("Key");
  expect(
    editMap("Lock the door and move the key to a missing room", [moved]),
  ).toBeUndefined();
  expect(moved.network!.nodes[6].feature).toBe("Door");
  const second = editMap("Add a door between T 2 and the chamber", [moved])!;
  expect(editMap("Remove the door", [second])).toBeUndefined();
  const restored = editMap("Remove the door between T 2 and T 1", [second])!;
  expect(validNetwork(restored.network)).toBe(true);
  expect(route(restored.network!, 0, 5)).toEqual([0, 1, 3, 6, 5]);
  expect(editMap("Undo the last change", [second, restored])).toEqual(second);
  expect(route(base.network!, 0, 5)).toEqual([0, 1, 3, 5]);
});

test("Follow-ups stay on a public endpoint on the selected floor", () => {
  const base = cave();
  const placed = editMap(
    "Place a key at T 1 and add a bridge between T 1 and T 2",
    [base],
  )!;
  const extended = editMap("Add a room to the east", [placed])!;
  expect(extended.network!.links.at(-1)).toEqual([5, 7]);
  const moved = editMap("Move the key to the chamber", [extended])!;
  expect(moved.network!.nodes[5].feature).toBe("Key");
  expect(
    editMap("Move the key to the east exit", [
      editMap("Put a key at T 1", [moved])!,
    ]),
  ).toBeUndefined();
  const home = mapRequest("Two-storey house");
  const floor = editMap("Add a room to the west", [{ ...home, floor: 1 }])!;
  expect(floor.network!.nodes.at(-1)?.level).toBe(1);
  const downstairs = editMap("Add another junction", [{ ...floor, floor: 0 }])!;
  expect(downstairs.network!.nodes.at(-3)?.level).toBe(0);
});

test("VTT validation catches damaged PNGs, bad geometry, and unsafe floor inputs before export", () => {
  const m = cave();
  m.columns = 1;
  m.marks = [{ kind: "Door", floor: 0, points: [[15, 0]] }];
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const page = battlemap(m, png, 1, new Uint8ClampedArray(16), 2);
  expect(page.portals[0].bounds[0].y).toBe(0);
  expect(() => validateTabletop(page)).not.toThrow();
  expect(() => validateTabletop({ ...page, image: "" })).toThrow(/image/);
  expect(() =>
    validateTabletop({
      ...page,
      resolution: { ...page.resolution, pixels_per_grid: 2 },
    }),
  ).toThrow(/image/);
  expect(() =>
    validateTabletop({
      ...page,
      line_of_sight: [
        [
          { x: 0, y: 0 },
          { x: 0, y: 0 },
        ],
      ],
    }),
  ).toThrow(/wall/);
  page.portals[0].position.x = NaN;
  expect(() => validateTabletop(page)).toThrow(/door/);
  expect(() => playerTabletop({ ...m, floor: 5 }, 768)).toThrow(/public/);
  expect(() => playerTabletop({ ...m, columns: Infinity }, 768)).toThrow(
    /grid/,
  );
  expect(() =>
    playerTabletop({ ...m, network: { nodes: [], links: [[0, 1]] } }, 768),
  ).toThrow(/connections/);
});

const character = (name: string) =>
  updateWorld([], "Character | " + name + " | A ranger", { cues: [] })[0];
const image = (prompt: string): Task => ({ type: "image", prompt, seconds: 0 });

test("Only a same-project follow-up reuses the latest named people and their current details", async () => {
  const [aria, rook] = ["Aria", "Rook"].map(character);
  const entries = [aria, rook];
  vi.mocked(readWork).mockResolvedValue({ value: entries });
  const first = image("Draw Aria");
  await groundTasks([first], "a");
  const result = await runTask(first, "a", undefined, "");
  const prior: Message = { role: "assistant", ...result };
  expect(prior.media?.portraitIds).toEqual([aria.id]);
  aria.description = "Red scarf";
  const repeat = async (q: string, scope = "a", history = [prior]) => {
    const t = image(q);
    await groundTasks([t], scope, history, q);
    return t.grounding;
  };
  expect((await repeat("Draw her again by a fire"))?.refs[0].text).toContain(
    "Red scarf",
  );
  expect(
    (await repeat("Draw Rook with the same character"))?.portraitIds,
  ).toEqual([rook.id]);
  const edit = {
    ...image("Draw Aria · Same character at sea"),
    edit: true,
    imageId: prior.images![0].id,
  };
  const refined: Task = { ...edit };
  await groundTasks([refined], "a", [prior], "Same character at sea");
  expect(refined.grounding?.portraitIds).toEqual([aria.id]);
  const unrelated: Task = { ...edit, imageId: "a_different_source" };
  await groundTasks([unrelated], "a", [prior], "Same character at sea");
  expect(unrelated.grounding).toBeUndefined();
  expect(
    await repeat("Draw a lake without the same character"),
  ).toBeUndefined();
  expect(await repeat("Draw her again", "b")).toBeUndefined();
  expect(
    await repeat("Draw her again", "a", [
      prior,
      { role: "assistant", content: "Other topic" },
    ]),
  ).toBeUndefined();
  expect(await repeat("Draw a new character")).toBeUndefined();
  expect(
    (await runTask(first, "a", undefined, "", undefined, true)).media
      ?.portraitIds,
  ).toBeUndefined();
  entries.push(character("Aria"));
  expect(await repeat("Draw her again")).toBeUndefined();
});

test("Groups resolve together or not at all, even if a place comes first", () => {
  const [a, b, c] = ["Ária", "Borin", "Clea"].map(character);
  const port = updateWorld([], "Location | Port | Town", { cues: [] })[0];
  const group = [a.id, b.id, c.id];
  const named = visualGrounding(
    [port, a, b, c],
    "At Port with A\u0301ria, Borin and Clea",
  );
  expect(named.refs.map((r) => r.id)).toEqual(group);
  expect(
    visualGrounding([a, b, c], "Draw them again", group).portraitIds,
  ).toEqual(group);
  expect(visualGrounding([a, c], "Draw them again", group).portraitIds).toEqual(
    [],
  );
});
