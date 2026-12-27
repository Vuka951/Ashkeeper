import { test, expect } from "vitest";
import { branchStory, recordTurn } from "../src/lib/utils/story";
import { playerSession } from "../src/lib/utils/portableAdventure";

const original = {
  name: "Journey",
  hero: "Scout",
  inventory: "Old coin",
  rules: "Take turns",
  quests: "Find a bridge",
  recap: "Still lost",
  place: "lake",
  log: [],
};

test("branching before a trip restores the party as it was before travel and excludes later events", () => {
  const log = recordTurn(original, "lake", "Travel to town", "Arrived");
  const updated = {
    ...original,
    hero: "Other",
    inventory: "",
    rules: "New",
    quests: "",
    recap: "Home!",
    place: "town",
    log,
  };
  expect(branchStory(updated, 0, "town")).toEqual({
    ...original,
    name: "Journey · 0",
  });
  expect(branchStory(updated, 1, "town")).toEqual({
    ...updated,
    name: "Journey · 1",
  });
  expect(updated.log).toHaveLength(1);
  expect(JSON.stringify(playerSession(updated))).not.toMatch(
    /Old coin|Scout|Still lost|before/,
  );
});
test("legacy turns keep current player settings and discard future recaps", () => {
  const legacy = {
    ...original,
    log: [{ scene: "start", action: "go", reply: "ok" }],
  };
  expect(branchStory(legacy, 0, "lake")).toMatchObject({
    hero: "Scout",
    recap: "",
    place: "start",
    log: [],
  });
});

test("do not restore malformed or unexpected fields from an imported snapshot", () => {
  const log = recordTurn(original, "lake", "Go", "Town");
  const damaged = JSON.parse(JSON.stringify(log));
  damaged[0].before.inventory = { secret: "malformed" };
  damaged[0].before.name = "Unknown";
  expect(branchStory({ ...original, log: damaged }, 0, "lake")).toMatchObject({
    name: "Journey · 0",
    inventory: "Old coin",
    recap: "",
  });
});
