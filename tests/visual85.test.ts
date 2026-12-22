import { test, expect } from "vitest";
import {
  fitPortrait,
  savePortrait,
} from "../src/lib/queries/characterReference";
import { removeDust, blendSelection } from "../src/lib/utils/retouch";
import {
  networkFor,
  checkNetwork,
  editMap,
  floorNetwork,
  validNetwork,
} from "../src/lib/utils/maps";
import { mapRequest } from "../src/lib/utils/actions";
import {
  building,
  buildingGrounds,
  refurnish,
  movePoint,
} from "../src/lib/utils/buildings";
import { validMarks, marksFor } from "../src/lib/utils/mapMarks";

test("Protected portraits stay centred in tall and wide frames, and require an explicit project", () => {
  expect(fitPortrait(512, 768, 1024, 512)).toEqual([0, 256, 512, 256]);
  expect(fitPortrait(768, 512, 512, 1024)).toEqual([256, 0, 256, 512]);
  expect(() => savePortrait("", "hero", null)).toThrow(/project/);
  expect(() => savePortrait("p", "", null)).toThrow(/project/);
});

test("Dust correction preserves lines, transparent edges and unselected pixels", () => {
  const pixels = new Uint8ClampedArray(8 * 8 * 4).fill(255);
  const i = (x: number, y: number) => (y * 8 + x) * 4;
  for (const [x, y] of [
    [2, 2],
    [5, 5],
    [2, 5],
    [3, 5],
    [5, 2],
  ])
    pixels[i(x, y)] = 0;
  pixels[i(5, 1) + 3] = 0;
  const before = pixels.slice();
  removeDust(pixels, 8, 8);
  expect(pixels[i(2, 2)]).toBe(255);
  expect(pixels[i(2, 5)]).toBe(0);
  expect(pixels[i(5, 2)]).toBe(0);
  const mask = new Uint8ClampedArray(8 * 8 * 4);
  mask[i(2, 2) + 3] = 128;
  blendSelection(pixels, before, mask);
  expect(pixels[i(2, 2)]).toBe(128);
  expect(pixels[i(5, 5)]).toBe(0);
});

test("Generated room and floor counts fit the point budget and connected geometry", () => {
  for (const levels of [1, 2, 5, 12]) {
    for (const rooms of [1, 2, 4, 5, 6, 9, 10]) {
      const net = building(levels, "", rooms);
      expect(validNetwork(net)).toBe(true);
      expect(checkNetwork(net)).toEqual([]);
      expect(floorNetwork(net, levels - 1).nodes.length).toBeLessThanOrEqual(
        rooms + 1,
      );
    }
  }
  const net = networkFor(
    "three-storey castle with six rooms, a chapel, library and a forge",
  )!;
  expect(net.nodes).toHaveLength(21);
  expect(net.nodes.map((n) => n.furnishing)).toEqual(
    expect.arrayContaining(["Chapel", "Library", "Workshop"]),
  );
  expect(
    validNetwork({
      ...net,
      nodes: net.nodes.map((n) => ({ ...n, furnishing: "bogus" })),
    }),
  ).toBe(false);
});

test("Room styling in chat preserves other floors and linked stairs", () => {
  const map = mapRequest("two storey house");
  const next = editMap("Turn the kitchen into a chapel", [map])!;
  expect(next.network!.nodes[1].furnishing).toBe("Chapel");
  expect(map.network!.nodes[1].furnishing).toBe("Kitchen");
  expect(next.network!.links).toEqual(map.network!.links);
  const edited = movePoint(refurnish(next.network!, 6, "Garden"), 4, 48, 53);
  expect(edited.nodes[9]).toMatchObject({ x: 48, y: 53 });
  expect(edited.nodes[6].furnishing).toBe("Garden");
  expect(next.network!.nodes[6].furnishing).toBe("Library");
  expect(
    editMap("Turn the second floor bedroom into a kitchen", [next]),
  ).toBeUndefined();
});

test("Editable grounds are on the ground floor only and exclusions are respected", () => {
  const map = mapRequest("two storey house");
  map.marks = buildingGrounds(
    "garden with a driveway and a river but no pond",
    map.network,
  );
  expect(validMarks(map.marks)).toBe(true);
  expect(marksFor({ ...map, floor: 1 })).toHaveLength(0);
  const kinds = marksFor(map).map((m) => m.kind);
  expect(kinds).toEqual(
    expect.arrayContaining(["Meadow", "Trees", "Road", "River"]),
  );
  expect(kinds).not.toContain("Pond");
  expect(
    buildingGrounds("garden with a river", networkFor("three T-junctions")),
  ).toBeUndefined();
});
