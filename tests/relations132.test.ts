import { expect, test } from "vitest";
import { worldContext, campaignBrief, family } from "../src/lib/utils/world";
import type { Entry } from "../src/components/projects/World";

function person(name: string, parents: string[] = []): Entry {
  return {
    id: name,
    name,
    type: "Character",
    parents,
    cues: [],
    description: "",
    detail: "",
    links: [],
    pins: [],
    notes: "private",
  };
}

test("family traversal handles cycles and chooses nearest generation for shared descendants", () => {
  const entries = [
    person("Ada", ["Jo"]),
    person("Sam", ["Ada"]),
    person("Alex", ["Sam"]),
    person("Jo", ["Alex", "Ada"]),
  ];
  expect(family(entries, "Ada")).toEqual([
    { id: "Sam", name: "Sam", depth: 1 },
    { id: "Jo", name: "Jo", depth: 1 },
    { id: "Alex", name: "Alex", depth: 2 },
  ]);
});
test("character evidence preserves the named character, family, home and real links without presenter notes", () => {
  const entries = [
    person("Adara"),
    {
      ...person("Ada", ["Eli", "gone"]),
      parent: "Tower",
      links: ["missing", "Jo"],
    },
    person("Jo", ["Ada"]),
    person("Eli"),
    { ...person("Tower"), type: "Location" },
  ];
  const ids: string[] = [];
  const text = worldContext(entries, "Where is Ada?", ids);
  expect(ids[0]).toBe("Ada");
  expect(text[0]).toContain("Parents · Eli");
  expect(text[0]).toContain("Children · Jo");
  expect(text[0]).toContain("Location · Tower");
  expect(text[0]).toContain("Linked · Jo");
  expect(worldContext(entries, "Jo")[0]).toContain("Parents · Ada");
  const brief = campaignBrief(entries, "Ada");
  expect(brief.records[0].name).toBe("Ada");
  expect(brief.data.find((r) => r.name === "Ada")?.relationships).toContain(
    "Children · Jo",
  );
  expect(JSON.stringify([text, brief.data])).not.toMatch(
    /private|undefined|missing|gone/,
  );
});
