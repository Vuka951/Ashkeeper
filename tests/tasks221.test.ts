import { expect, test } from "vitest";
import { taskCommand } from "../src/lib/utils/taskCommand";

test("explicit composer requests treat the entire title as data", () => {
  for (const input of [
    "/task Open workspace",
    "Please add a task: Open workspace",
    "Can you create a new project task Open workspace",
  ])
    expect(taskCommand(input)).toEqual({
      kind: "add",
      title: "Open workspace",
    });
  expect(taskCommand("/task")).toEqual({ kind: "add", title: "" });
});
test("avoid ambiguous or quoted requests", () => {
  for (const input of [
    "explain how to add a task",
    "create a taskbar",
    "/tasking",
    "'add a task: help'",
    "- /task Book",
  ])
    expect(taskCommand(input)).toBeUndefined();
});

test("route rejected slash commands to help", () => {
  for (const t of ["/task One\nTwo", "/task " + "A".repeat(513)])
    expect(taskCommand(t)).toEqual({ kind: "help" });
});
