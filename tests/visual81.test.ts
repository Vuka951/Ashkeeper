import { expect, test } from "vitest";
import { mapRequest } from "../src/lib/utils/actions";
import { patchBounds } from "../src/lib/utils/retouch";
import {
  checkNetwork,
  editMap,
  floorNetwork,
  networkFor,
  validNetwork,
} from "../src/lib/utils/maps";
import { addFloor, building, movePoint } from "../src/lib/utils/buildings";
import { validMarks, marksFor } from "../src/lib/utils/mapMarks";

test("Small masks retain context at all four edges and fit every selected pixel", () => {
  const w = 1200,
    h = 800;
  const mask = new Uint8ClampedArray(w * h * 4);
  expect(() => patchBounds(mask, w, h)).toThrow(/Brush/);
  for (const [x, y] of [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
    [800, 490],
  ]) {
    mask.fill(0);
    mask[(y * w + x) * 4 + 3] = 255;
    const patch = patchBounds(mask, w, h);
    expect(patch.w).toBe(256);
    expect(patch.h).toBe(256);
    expect(x >= patch.left && x < patch.left + patch.w).toBe(true);
    expect(y >= patch.top && y < patch.top + patch.h).toBe(true);
    expect(patch.left + patch.w <= w && patch.top + patch.h <= h).toBe(true);
  }
  mask.fill(255);
  expect(patchBounds(mask, w, h)).toEqual({ w, h, left: 0, top: 0 });
});
test("Chat produces bounded multi-floor buildings with paired stairs", () => {
  for (const [text, levels] of [
    ["A three-storey tavern", 3],
    ["A house with 2 floors", 2],
    ["a multi-level castle", 2],
    ["a tower with 25 stories", 12],
  ] as const) {
    const net = networkFor(text)!;
    expect(validNetwork(net)).toBe(true);
    expect(checkNetwork(net)).toEqual([]);
    expect(floorNetwork(net, levels - 1).nodes).toHaveLength(5);
    expect(floorNetwork(net, levels).nodes).toHaveLength(0);
  }
  expect(
    networkFor("a cave corridor with two T junctions and a room")?.nodes.some(
      (n) => n.feature === "Stairs",
    ),
  ).toBe(false);
});
test("Moving the middle landing moves the full stairwell and preserves unrelated rooms", () => {
  const net = building(3),
    moved = movePoint(net, 9, 47, 51);
  expect(
    moved.nodes
      .filter((n) => n.feature === "Stairs")
      .every((n) => n.x === 47 && n.y === 51),
  ).toBe(true);
  expect(net.nodes[9].x).toBe(50);
  expect(moved.nodes[0]).toEqual(net.nodes[0]);
  net.nodes[4].x = 43;
  expect(checkNetwork(net).join(" ")).toMatch(/Align/);
});
test("Copying the top floor includes drawn terrain, doors and links on an independent version", () => {
  const map = mapRequest("house");
  map.marks = [
    {
      kind: "Pond",
      floor: 0,
      points: [
        [0, 1],
        [9, 9],
        [3, 7],
      ],
    },
    { kind: "Door", floor: 0, points: [[2, 1]] },
  ];
  const next = editMap("Add another floor", [map])!;
  expect(next.floor).toBe(1);
  expect(marksFor(next).map((m) => m.kind)).toEqual(["Pond", "Door"]);
  expect(validMarks(next.marks)).toBe(true);
  expect(
    validMarks([
      {
        kind: "Meadow",
        floor: 0,
        points: [
          [0, 1],
          [9, 9],
        ],
      },
    ]),
  ).toBe(false);
  expect(checkNetwork(next.network!)).toEqual([]);
  expect(map.marks).toHaveLength(2);
  expect(map.network?.nodes.some((n) => n.feature === "Stairs")).toBe(false);
  expect(addFloor({ ...next, network: building(12) })).toBeUndefined();
});

import { referencedCharacter } from "../src/lib/queries/characterReference";
import { updateWorld } from "../src/lib/utils/world";
test("Artwork selection uses a single referenced project character only", () => {
  const alice = updateWorld([], "Character | Alice | Pilot", {
    image: 2,
    cues: [],
  })[0];
  const bob = updateWorld([], "Character | Bob | Doctor", {
    image: 3,
    cues: [],
  })[0];
  const ship = updateWorld([], "Location | Ship | Freighter", {
    image: 1,
    cues: [],
  })[0];
  expect(referencedCharacter([alice, bob, ship], [ship, alice])?.image).toBe(2);
  expect(referencedCharacter([alice, bob, ship], [ship])).toBeUndefined();
  expect(referencedCharacter([alice, bob, ship], [bob, alice])).toBeUndefined();
  expect(referencedCharacter([alice], [bob])).toBeUndefined();
});
