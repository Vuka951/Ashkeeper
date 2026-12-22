import { expect, test } from "vitest";
import { cropArea, patchSize, sharpen } from "../src/lib/utils/retouch";
import { reconnect, marksFor, validMarks } from "../src/lib/utils/mapMarks";
import {
  checkNetwork,
  validNetwork,
  type MapRecipe,
  type Network,
} from "../src/lib/utils/maps";
import { battlemap } from "../src/lib/utils/mapPack";

test("Crop respects reverse drags and canvas edges", () => {
  expect(cropArea([30, 47], [-4, 12], 25, 30)).toEqual({
    left: 0,
    top: 12,
    w: 25,
    h: 18,
  });
  expect(cropArea([20, 34], [20, 120], 768, 768)).toBeUndefined();
});
test("Keep fill inside local model limits and preserve alpha on sharpen", () => {
  for (const dimensions of [
    [33, 21],
    [999, 600],
    [1408, 128],
    [512, 512],
    [2048, 2048],
  ] as const) {
    const size = patchSize(dimensions[0], dimensions[1]);
    for (const n of size)
      expect(n % 64 === 0 && n >= 256 && n <= 768).toBe(true);
  }
  const pixels = new Uint8ClampedArray(36).fill(100);
  pixels[16] = 150;
  pixels[19] = 255;
  sharpen(pixels, 3, 3);
  expect(pixels[16]).toBeGreaterThan(150);
  expect(pixels[19]).toBe(255);
  expect(pixels[3]).toBe(100);
});
test("Reconnect detached rooms and floors while preserving doors and secrets", () => {
  const original: Network = {
    nodes: [
      { label: "Door", feature: "Door", x: 10, y: 15 },
      { label: "Secret", x: 50, y: 10, secret: true },
      { label: "Library", x: 12, y: 15, level: 1, feature: "Torch" },
    ],
    links: [],
  };
  const net = reconnect(original);
  expect(validNetwork(net)).toBe(true);
  expect(checkNetwork(net)).toEqual([]);
  expect(net.nodes.slice(0, 3)).toEqual(original.nodes);
  expect(original.links).toHaveLength(0);
  expect(net.nodes.filter((n) => n.feature === "Stairs")).toHaveLength(2);
  expect(reconnect(net)).toEqual(net);
});
const map: MapRecipe = {
  kind: "map",
  theme: "Stone dungeon",
  layout: "Connected",
  grid: false,
  width: 12,
  columns: 20,
  marks: [
    {
      kind: "Room",
      floor: 1,
      points: [
        [3, 4],
        [32, 5],
        [90, 25],
      ],
    },
    {
      kind: "Wall",
      floor: 0,
      points: [
        [0, 0],
        [50, 70],
        [80, 90],
      ],
    },
    { kind: "Door", floor: 0, points: [[40, 20]] },
    { kind: "Torch", floor: 0, points: [[50, 10]] },
  ],
  network: {
    nodes: [{ label: "Hidden", feature: "Torch", x: 20, y: 10, secret: true }],
    links: [],
  },
};
test("Player VTT walls and fixtures use the active floor and respect hidden layers", () => {
  expect(marksFor({ ...map, floor: 1 })).toHaveLength(1);
  const pack = battlemap(map, "", 1000, new Uint8ClampedArray(16), 2);
  expect(pack.line_of_sight).toEqual([
    [
      { x: 0, y: 0 },
      { x: 10, y: 14 },
      { x: 16, y: 18 },
    ],
  ]);
  expect(pack.portals[0].position).toEqual({ x: 8, y: 4 });
  expect(pack.lights).toHaveLength(1);
  const hidden = battlemap(
    { ...map, hideWalls: true, hideLighting: true, hideObjects: true },
    "",
    1000,
    new Uint8ClampedArray(16),
    2,
  );
  expect(hidden.line_of_sight).toEqual([]);
  expect(hidden.portals).toEqual([]);
  expect(hidden.lights).toEqual([]);
});
test("Reject malformed or oversized imported geometry", () => {
  expect(validMarks(map.marks)).toBe(true);
  for (const points of [
    [[12, 3]],
    [
      [0, 0],
      [0, 2],
      [2, NaN],
    ],
    Array(65).fill([0, 5]),
  ])
    expect(validMarks([{ kind: "Room", floor: 0, points }])).toBe(false);
});
