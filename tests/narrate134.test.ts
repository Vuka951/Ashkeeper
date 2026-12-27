import { test, expect } from "vitest";
import { storyEvidence } from "../src/lib/utils/story";
const scene = {
  id: "tower",
  type: "Scene",
  name: "Tower",
  description: "A stone tower.",
  dialogue: "Look up!",
  links: [],
  notes: "GM secret",
  detail: "GM secret",
  fields: { trap: "GM secret" },
};
const hero = { ...scene, type: "Character", name: "Scout", id: "scout" };
const slot = {
  name: "Journey",
  hero: "scout",
  place: "tower",
  inventory: "Boots",
  quests: "Save the keep",
  rules: "Take turns",
  recap: "We walked",
  log: [
    { scene: "tower", action: "Look", reply: "A clue!" },
    ...Array.from({ length: 10 }, (_, i) => ({
      scene: "forest",
      action: "Run",
      reply: "Trail " + i,
    })),
  ],
};
test("narrator remembers the last visit, prioritizes the hero and omits GM records", () => {
  const data = storyEvidence(
    slot,
    scene,
    [...Array(20).fill({ ...scene, id: "other" }), hero],
    "Search",
  );
  const result = JSON.parse(data);
  expect(result.lastVisit).toContain("A clue!");
  expect(result.hero.name).toBe("Scout");
  expect(result.location.dialogue).toBe("Look up!");
  expect(result.recent).toHaveLength(4);
  expect(result.recent.at(-1)).toContain("Trail 9");
  expect(data).not.toContain("GM secret");
});
test("packed story records stay valid JSON at the native prompt boundary", () => {
  const description = '"'.repeat(5000);
  const actor = { ...hero, description };
  const data = storyEvidence(
    { ...slot, recap: description, inventory: description },
    { ...scene, description },
    [...Array(5).fill({ ...scene, id: "other", description }), actor],
    "Inspect",
  );
  expect(data.length).toBeLessThanOrEqual(8500);
  expect(JSON.parse(data)).toMatchObject({
    hero: { name: "Scout" },
    action: "Inspect",
  });
});
