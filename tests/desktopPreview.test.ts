import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("the desktop browser matrix covers offline controls and the built syntax worker", () => {
  const workflow = readFileSync(".github/workflows/desktop.yml", "utf8");
  const filter = new RegExp(
    workflow.match(/DESKTOP_TESTS: "([^"]+)"/)?.[1] ?? "(?!)",
  );
  for (const name of [
    "shared form controls",
    "Task requests",
    "Screen checks",
    "Precise editor checks",
    "Voice review",
    "Memory continuity",
    "Code verification",
    "Local calculation",
  ])
    expect(filter.test(name), name).toBe(true);
  expect(workflow.match(/\$\{\{ env.DESKTOP_TESTS \}\}/g)).toHaveLength(2);
  expect(workflow).toMatch(
    /ASHKEEPER_PREVIEW: '1'\s+run: .*Code verification runs static/,
  );
});
