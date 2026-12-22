import { expect, test } from "vitest";
import { chatAction } from "../src/lib/utils/actions";
test("Project requests", () => {
  expect(chatAction("Create a project for my D&D campaign.")).toEqual({
    kind: "project",
    name: "D&D campaign",
  });
  expect(
    chatAction("Could you start a new project called “Coast”?")?.name,
  ).toBe("Coast");
  expect(chatAction("Explain how to create a project")).toBeUndefined();
  expect(chatAction("Read this:\nCreate a project")).toBeUndefined();
});
