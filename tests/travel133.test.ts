import { test, expect } from "vitest";
import { previousPlace, reachable } from "../src/lib/utils/story";
import { playerWorld } from "../src/lib/utils/portableAdventure";

test("journeys and portable scenes share pin boundaries and fog", () => {
  const map = {
    id: "isle",
    type: "Map",
    name: "Isle",
    description: "",
    links: ["road", "isle"],
    pins: [
      { x: 0, y: 0, target: "town" },
      { x: 19, y: 20, target: "hidden" },
      { x: 100, y: 10, target: "edge" },
      { x: -1, y: 50, target: "invalid" },
      { x: 10, y: 15, target: "town" },
    ],
    fog: [21],
  };
  expect([...reachable(map)]).toEqual(["road", "town"]);
  const scenes = [
    map,
    ...["road", "town", "hidden", "edge", "invalid"].map((id) => ({
      ...map,
      id,
      pins: [],
    })),
  ];
  expect(
    playerWorld(scenes, new Set(scenes.map((s) => s.id)), [])[0].pins.map(
      (p) => p.target,
    ),
  ).toEqual(["town", "town"]);
});
test("walking back through a journal unwinds one-way map links and respects branch points", () => {
  const step = (scene: string, to: string, returning = false) => ({
    scene,
    travel: { to, returning },
    action: "Travel",
    reply: "",
  });
  const log = [
    step("isle", "port"),
    step("port", "cave"),
    { scene: "cave", action: "Wait", reply: "Quiet" },
    step("cave", "port", true),
  ];
  expect(previousPlace(log.slice(0, 3), "cave")).toBe("port");
  expect(previousPlace(log, "port")).toBe("isle");
  expect(previousPlace(log, "forest")).toBeUndefined();
  expect(
    previousPlace([...log, step("port", "isle", true)], "isle"),
  ).toBeUndefined();
});
