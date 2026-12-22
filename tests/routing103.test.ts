import { expect, test } from "vitest";
import { decide, plannerGuide } from "../src/lib/utils/router";
import { chatAction } from "../src/lib/utils/actions";
const city = "Generate a top-down map of a city";
const step = (tool: string, args: string) => ({ tool, args, seconds: 0 });
function pick(input: string, tool: string, args = input) {
  return decide(JSON.stringify({ steps: [step(tool, args)] }), input, []);
}
const overhead = {
  kind: "plan",
  tasks: [{ type: "image", image: { style: "overhead" } }],
};
test("unsupported scenes use one image path, even when a planner guessed a cave", () => {
  for (const tool of ["map", "designMap", "image"]) {
    for (const prompt of [
      city,
      city + " with winding paths",
      "Draw a map of the floating mushroom archipelago",
      "Create an overhead map of a city with a castle",
      "Generate a map of a wilderness region",
      "Draw a top down map of a village",
    ]) {
      expect(pick(prompt, tool, "cave")).toMatchObject(overhead);
      expect(chatAction(prompt)).toMatchObject(overhead);
    }
  }
  for (const n of [2048, 4096])
    expect(plannerGuide(n)).toContain("settlements");
});
test("preserves the correct tool for a playable layout, drawing, or mixed plan", () => {
  expect(
    pick("Make a connected cave with two T junctions and a room", "map"),
  ).toMatchObject({ kind: "map", layout: "Connected" });
  expect(pick("Draw an illustrated map of a castle", "map")).toMatchObject(
    overhead,
  );
  expect(pick("Make a playable map of a nebula", "map")).toMatchObject({
    kind: "clarify",
  });
  expect(pick("Tell me about a city map", "chat")).toMatchObject({
    kind: "chat",
  });
  const mixed = decide(
    JSON.stringify({ steps: [step("map", city), step("music", "City theme")] }),
    city + " and compose music",
    [],
  );
  expect(mixed).toMatchObject({
    kind: "plan",
    tasks: [{ type: "image", prompt: city }, { type: "music" }],
  });
});

import { route } from "../src/lib/utils/maps";
test("One graph supports urban and natural scales with reproducible reachable paths", () => {
  for (const area of ["city", "village", "wilderness", "region"]) {
    const q = "Create a playable map of a " + area + " with a river seed 42";
    const first = pick(q, "image");
    if (first?.kind !== "map" || !first.network) throw Error("Missing network");
    expect(first.atlas?.river).toBe(true);
    expect(first).toEqual(pick(q, "map"));
    for (let i = 1; i < first.network.nodes.length; i++)
      expect(route(first.network, 0, i)).not.toHaveLength(0);
  }
});

import { mapRequest } from "../src/lib/utils/actions";
test("Playable locations respect geometry ahead of regional defaults and retain the actual seed", () => {
  const floor = mapRequest(
    "Playable forest path with two T-junctions and a chamber",
  );
  expect(floor.atlas).toBeUndefined();
  expect(floor.network?.nodes.filter((n) => /^T /.test(n.label))).toHaveLength(
    2,
  );
  expect(mapRequest("Playable city", 49)).toEqual(
    mapRequest("Playable city seed 49", 75),
  );
});

test("An explicit overhead view beats a guessed landscape preset", () => {
  const steps = [
    { tool: "image", image: { style: "landscape" }, args: "city", seconds: 0 },
  ];
  expect(decide(JSON.stringify({ steps }), city, [])).toMatchObject(overhead);
});
