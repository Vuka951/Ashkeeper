import { expect, test } from "vitest";
import { handoff, teamPlan } from "../src/lib/utils/team";
import { mapRequest } from "../src/lib/utils/actions";
test("brief, draft and review survive long handoffs", () => {
  const text = handoff(
    teamPlan("/team code a search")!,
    Array.from({ length: 12 }, (_, i) => ({
      content: "Start " + i + "x".repeat(9000) + "End " + i,
    })),
  );
  expect(text).toContain("Step 2 · Developer");
  expect(text).toContain("End 0");
  expect(text).toContain("Start 11");
  expect(text.length).toBeLessThanOrEqual(5000);
});
test("pass a reported mismatch and map layout without private fields", () => {
  const map = mapRequest("Cave with two T-junctions and a room");
  Object.assign(map.network!.nodes[0], { secret: true, label: "private" });
  const text = handoff(
    [],
    [
      {
        content: "private",
        media: {
          id: 5,
          prompt: "harbour",
          kind: "image",
          seed: 1,
          lyrics: "private",
          check: { match: false, note: "no boat" },
        },
      },
      { content: "private", map },
    ],
  );
  expect(text).toContain("Possible mismatch: no boat");
  expect(text).toContain(map.layout);
  expect(text).not.toContain("private");
});
