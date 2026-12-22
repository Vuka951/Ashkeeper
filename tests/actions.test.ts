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
