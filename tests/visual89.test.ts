import { test, expect, vi } from "vitest";
import { mapRequest } from "../src/lib/utils/actions";
import {
  editMap,
  route,
  checkNetwork,
  validNetwork,
} from "../src/lib/utils/maps";
import { battlemap } from "../src/lib/utils/mapPack";
import { updateWorld, visualReferences } from "../src/lib/utils/world";
import {
  characterReference,
  portraitSlot,
} from "../src/lib/queries/characterReference";
import { readWork } from "../src/lib/queries/work";

vi.mock("../src/lib/queries/work", () => ({ readWork: vi.fn() }));

test("Doors split the existing path, span the passage and require a reachable key", () => {
  const m = mapRequest("A cave with two T junctions and a big room");
  const locked = editMap(
    "Put a locked door between the first junction and the second junction",
    [m],
  )!;
  const net = locked.network!;
  expect(validNetwork(net)).toBe(true);
  expect(net.nodes[6]).toMatchObject({ feature: "Locked door", x: 36, y: 43 });
  expect(route(net, 0, 5)).toEqual([0, 1, 6, 3, 5]);
  expect(route(m.network!, 0, 5)).toEqual([0, 1, 3, 5]);
  expect(checkNetwork(net).join(" ")).toContain("Place a key");
  const wrong = editMap("Put a key in the chamber", [locked])!;
  expect(checkNetwork(wrong.network!).join(" ")).toContain("Place a key");
  const keyed = editMap(
    "Remove the key from the chamber and put a key at T 1",
    [wrong],
  )!;
  expect(checkNetwork(keyed.network!)).toEqual([]);
  const bypass = editMap("Connect the east exit to the chamber", [keyed])!;
  expect(checkNetwork(bypass.network!).join(" ")).toContain("bypasses");
  const [portal] = battlemap(
    keyed,
    "",
    768,
    new Uint8ClampedArray(16),
    2,
  ).portals;
  expect(portal.bounds[0].y).toBeCloseTo(portal.bounds[1].y);
  expect(portal.bounds[0].x).not.toEqual(portal.bounds[1].x);
});
test("Named edits respect existing features, ambiguous names, floors and stairs", () => {
  const house = mapRequest("Two-storey house");
  const edit = editMap("Put a chest in the library on the second floor", [
    house,
  ])!;
  expect(edit.floor).toBe(1);
  expect(edit.network!.nodes[6]).toMatchObject({
    feature: "Chest",
    furnishing: "Library",
  });
  expect(edit.network!.nodes[2].feature).toBe("Plain");
  expect(checkNetwork(edit.network!)).toEqual([]);
  expect(editMap("Place a torch in the library", [edit])).toBeUndefined();
  expect(editMap("Place a trap in the bedroom", [edit])).toBeUndefined();
  expect(editMap("Put a key at stairs 2", [edit])).toBeUndefined();
  expect(editMap("Put a trap in room 85", [edit])).toBeUndefined();
  expect(editMap("Connect the kitchen to the library", [edit])).toBeUndefined();
  expect(
    editMap("Put a trap in the kitchen and put a torch in an unknown room", [
      house,
    ]),
  ).toBeUndefined();
  expect(house.network!.nodes[1].feature).toBe("Plain");
});
const character = (name: string) =>
  updateWorld([], "Character | " + name + " | A ranger", { cues: [] })[0];
test("Shared names resolve only explicit subjects, left to right", () => {
  const [rook, grey, aria] = ["Rook", "Rook Grey", "Aria"].map(character);
  const entries = [rook, grey, aria];
  expect(
    visualReferences(entries, "Aria and Rook Grey").map((r) => r.id),
  ).toEqual([aria.id, grey.id]);
  expect(
    visualReferences(entries, "Rook Grey, Aria and Rook").map((r) => r.id),
  ).toEqual([grey.id, aria.id, rook.id]);
  expect(visualReferences([...entries, character("Aria")], "Aria")).toEqual([]);
  expect(portraitSlot(768, 512, 2, 0, 512, 512)).toEqual([0, 64, 384, 384]);
  expect(portraitSlot(768, 512, 2, 1, 256, 512)).toEqual([448, 0, 256, 512]);
});
test("Group references use every pin and project the masks into the matching slots", async () => {
  const entries = ["Aria", "Rook"].map(character);
  const refs = visualReferences(entries, "Rook with Aria");
  const drawImage = vi.fn();
  const canvas = {
    getContext: () => ({ fillRect: vi.fn(), drawImage }),
    toDataURL: vi
      .fn()
      .mockReturnValueOnce("data:,scene")
      .mockReturnValueOnce("data:,mask"),
  };
  vi.stubGlobal("document", { createElement: () => canvas });
  vi.stubGlobal(
    "Image",
    class {
      naturalWidth = 512;
      naturalHeight = 512;
      async decode() {}
    },
  );
  const pin = {
    source: "data:image/png;base64,abc",
    protectedArea: "data:image/png;base64,mask",
    denoise: 0.3,
  };
  try {
    vi.mocked(readWork)
      .mockResolvedValueOnce({ value: entries })
      .mockResolvedValueOnce(pin)
      .mockResolvedValueOnce(null);
    expect(await characterReference("p", refs, [768, 512])).toBeUndefined();
    expect(drawImage).not.toHaveBeenCalled();
    vi.mocked(readWork)
      .mockResolvedValueOnce({ value: entries })
      .mockResolvedValueOnce({
        source: "data:image/png;base64,left",
        denoise: 0.75,
      })
      .mockResolvedValueOnce(pin);
    expect(await characterReference("p", refs, [768, 512])).toEqual({
      reference: "scene",
      mask: "mask",
      denoise: 0.3,
    });
    expect(readWork).toHaveBeenNthCalledWith(
      2,
      "p",
      "portrait-" + entries[1].id,
    );
    expect(drawImage.mock.calls[0][0].src).toContain("left");
    expect(drawImage.mock.calls[2].slice(1)).toEqual([384, 64, 384, 384]);
  } finally {
    vi.unstubAllGlobals();
  }
});
test("One request preserves the topology before applying named placements", () => {
  const built = mapRequest(
    "Generate two T junctions and a large chamber. Put a key at the first T junction and put a locked door between the second T junction and the chamber.",
  );
  expect(built.lock).toBe(true);
  expect(built.network!.nodes).toHaveLength(7);
  expect(built.network!.nodes[1].feature).toBe("Key");
  expect(built.network!.nodes[5].radius).toBe(19);
  expect(built.network!.nodes[6].feature).toBe("Locked door");
  expect(route(built.network!, 0, 5)).toEqual([0, 1, 3, 6, 5]);
  expect(checkNetwork(built.network!)).toEqual([]);
});
import { decide } from "../src/lib/utils/router";
test("Chat applies model-directed map edits to the existing layout", () => {
  const map = mapRequest("A cave with two T junctions and a big room");
  const result = decide(
    JSON.stringify({
      steps: [
        { tool: "editMap", args: "Place a chest in the chamber", seconds: 0 },
      ],
    }),
    "Could it have a treasure chest in that room?",
    [{ role: "assistant", content: "", map }],
  );
  expect(result?.kind).toBe("map");
  if (result?.kind !== "map") throw Error("Expected a mapped layout");
  expect(result.network!.nodes[5].feature).toBe("Chest");
  expect(result.network!.links).toEqual(map.network!.links);
  expect(map.network!.nodes[5].feature).toBeUndefined();
});
import { visualGrounding } from "../src/lib/utils/world";
import { corridorSpan } from "../src/lib/utils/mapFixtures";
test("Character pin selection is independent of capped text references", () => {
  const people = ["Borin", "Aria", "Rook", "Finn"].map(character);
  const port = updateWorld([], "Location | Port | Town", { cues: [] })[0];
  const { refs, portraitIds } = visualGrounding(
    [port, ...people],
    "At Port with Borin, Aria and Rook",
  );
  expect(refs).toHaveLength(3);
  expect(portraitIds).toEqual(people.slice(0, 3).map((p) => p.id));
  expect(
    visualGrounding(people, "Borin, Aria, Rook and Finn").portraitIds,
  ).toEqual([]);
  expect(
    visualGrounding([...people, character("Rook")], "Borin with Rook")
      .portraitIds,
  ).toEqual([]);
});
test("Door art and exported bounds span the corridor; future junctions extend the original endpoint", () => {
  const base = mapRequest(
    "A wide cave with three T junctions and a large chamber",
  );
  const edit = editMap("Put a door between T 1 and T 2", [base])!;
  const net = edit.network!;
  expect(net.nodes).toHaveLength(9);
  expect(corridorSpan(base.width, base.network!)).toBeCloseTo(10.4);
  expect(corridorSpan(edit.width, net)).toBeCloseTo(10.4);
  const [door] = battlemap(
    { ...edit, columns: 20 },
    "",
    512,
    new Uint8ClampedArray(16),
    2,
  ).portals;
  expect(Math.abs(door.bounds[1].x - door.bounds[0].x)).toBeCloseTo(
    (20 * 10.4) / 100,
  );
  const more = editMap("Add another junction", [edit])!;
  expect(more.network!.links.slice(-3)[0]).toEqual([7, 9]);
  expect(corridorSpan(more.width, more.network!)).toBeCloseTo(6.5);
});
