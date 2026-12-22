import { expect, test } from "vitest";
import { chatAction } from "../src/lib/utils/actions";
test("Project requests", () => {
  expect(chatAction("Create a project for my D&D campaign.")).toEqual({
    kind: "project",
    name: "D&D campaign",
  });
  expect(
    chatAction("Could you start a new project called “Coast”?"),
  ).toMatchObject({ name: "Coast" });
  expect(chatAction("Explain how to create a project")).toBeUndefined();
  expect(chatAction("Read this:\nCreate a project")).toBeUndefined();
});
test("Assistant names and instructions", () => {
  expect(
    chatAction(
      "Create an assistant called Bard that helps me write fantasy adventures",
    ),
  ).toMatchObject({
    kind: "assistant",
    profile: {
      name: "Bard",
      instruction: expect.stringContaining("fantasy adventures"),
    },
  });
  expect(chatAction("Use assistant Bard")).toEqual({
    kind: "use",
    name: "Bard",
  });
});
test("Layout requests preserve supported geometry", () => {
  expect(
    chatAction("Generate a cave corridor with a T-junction."),
  ).toMatchObject({
    kind: "map",
    theme: "Basalt cave",
    layout: "T junction",
    grid: false,
  });
  expect(chatAction("Draw a winding forest path with a grid")).toMatchObject({
    theme: "Forest trail",
    layout: "Winding path",
    grid: true,
  });
  expect(chatAction("Create a prompt for a cave map")).toBeUndefined();
});
import { matchesMedia } from "../src/lib/utils/actions";
test("Search only includes matching favourites in scope", () => {
  const a = chatAction(
    "Find my previous forest maps and show me the favourites in this project",
  );
  if (a?.kind !== "search") throw Error("Expected search");
  expect(a.terms).toEqual(["forest", "map"]);
  expect(matchesMedia(a, "Forest map", true, true)).toBe(true);
  expect(matchesMedia(a, "Forest map", false, true)).toBe(false);
  expect(matchesMedia(a, "Forest map", true, false)).toBe(false);
  expect(matchesMedia(a, "Cave map", true, true)).toBe(false);
});

test("Local model phrasing retains T junction", () => {
  expect(
    chatAction("Generate a top down cave corridor with the paths forming a T"),
  ).toMatchObject({ kind: "map", layout: "T junction" });
});
