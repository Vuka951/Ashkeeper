import { test, expect } from "vitest";
import { worldIssues } from "../src/lib/utils/worldIssues";
import type { Entry } from "../src/components/projects/World";
function location(id: string, parent?: string): Entry {
  return {
    id,
    name: id,
    parent,
    type: "Location",
    description: "",
    detail: "",
    links: [],
    cues: [],
    pins: [],
  };
}
test("find only entries in a location cycle, normalize duplicate names by type and leave branches untouched", () => {
  const world = [
    location("Town", "Harbor"),
    location("Harbor", "Bay"),
    location("Bay", "Harbor"),
    { ...location("other"), name: " town " },
    { ...location("hero"), type: "Character", name: "Town" },
  ];
  const before = structuredClone(world);
  expect(
    worldIssues(world).map(({ entry, reasons }) => [entry.id, reasons]),
  ).toEqual([
    ["Town", ["Duplicate name"]],
    ["Harbor", ["Location loop"]],
    ["Bay", ["Location loop"]],
    ["other", ["Duplicate name"]],
  ]);
  expect(world).toEqual(before);
});
test("report dangling links and invalid map coordinates, leave fogged pins alone", () => {
  const home = {
    ...location("Home"),
    pins: [{ x: 20, y: 10, target: "Bay" }],
    fog: [12],
  };
  const broken = {
    ...location("Bay", "lost"),
    pins: [{ x: 100, y: 10, target: "Home" }],
    links: ["old"],
  };
  const problems = worldIssues([home, broken]);
  expect(problems).toMatchObject([
    {
      entry: broken,
      reasons: ["Missing location", "Broken link", "Invalid map pin"],
    },
  ]);
  expect(worldIssues([home, { ...broken, ...problems[0].repair }])).toEqual([]);
  expect(broken.parent).toBe("lost");
});
