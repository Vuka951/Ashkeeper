import { expect, test } from "vitest";
import { teamPlan } from "../src/lib/utils/team";
test("team requests use four serial text steps and preserve the original goal", () => {
  const tasks = teamPlan(
    "/team Refactor this function\nDo not change its name",
  )!;
  expect(tasks.map((t) => t.expert)).toEqual([
    "Researcher",
    "Developer",
    "Researcher",
    "Developer",
  ]);
  expect(
    tasks.every(
      (t) => t.type === "text" && t.prompt.endsWith("Do not change its name"),
    ),
  ).toBe(true);
  expect(teamPlan("Work as a team to write a story")?.at(-1)?.expert).toBe(
    "Author",
  );
  expect(teamPlan("Explain /team to me")).toBeUndefined();
  expect(teamPlan("/team    ")).toBeUndefined();
});
