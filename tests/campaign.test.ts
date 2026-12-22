import type { Entry } from "../src/components/projects/World";
import { test, expect } from "vitest";
import {
  campaignBrief,
  campaignProposal,
  reconcileWorld,
  updateWorld,
  visualReferences,
  worldContext,
} from "../src/lib/utils/world";

const entries: Entry[] = [
  {
    ...updateWorld([], "Character | Borin | An old sailor", { cues: [] })[0],
    fields: { Appearance: "Red cloak", Inventory: "Longbow" },
    notes: "Secret twist",
    state: "At sea",
  },
  {
    ...updateWorld([], "Location | Port | On the coast", { cues: [] })[0],
    fields: { Weather: "Clear" },
  },
];

test("Campaign review requires opt-in and accepts only distinct visible fields on known entries", () => {
  const { fact, changes } = campaignProposal(
    [
      "A storm arrives.",
      "1 | Inventory | Longbow and compass",
      "1 | Inventory | Dagger",
      "1 | notes | Spoilers",
      "1 | State | Shipwrecked",
      "2 | Weather | Rain",
      "7 | State | Other",
    ].join("\n"),
    entries,
  );
  expect(fact).toBe("A storm arrives.");
  expect(changes).toHaveLength(3);
  expect(reconcileWorld(entries, changes)).toBe(entries);
  const selected = changes.map((c, i) => ({ ...c, selected: i !== 1 }));
  const next = reconcileWorld(entries, selected);
  expect(next[0]).toMatchObject({
    fields: { Appearance: "Red cloak", Inventory: "Longbow and compass" },
    state: "At sea",
    notes: "Secret twist",
  });
  expect(next[1].fields?.Weather).toBe("Rain");
  expect(() => reconcileWorld(next, selected)).toThrow(/changed/);
  expect(() =>
    reconcileWorld(entries, [
      { ...selected[0], field: "notes", before: undefined },
    ]),
  ).toThrow();
  expect(entries[0].fields?.Inventory).toBe("Longbow");
});

test("Campaign and visual evidence stay scoped and omit private notes", () => {
  const brief = campaignBrief(entries, "Borin");
  expect(brief.records[0].name).toBe("Borin");
  const refs = visualReferences(entries, "A portrait of Borin");
  expect(refs).toEqual([{ id: entries[0].id, text: "Borin, Red cloak" }]);
  expect(visualReferences(entries, "A portrait of Borina")).toEqual([]);
  const ids: string[] = [];
  const text = worldContext(entries, "Borin", ids);
  expect(ids).toEqual([entries[0].id]);
  expect(JSON.stringify([text, refs, brief.data])).not.toContain(
    "Secret twist",
  );
});
