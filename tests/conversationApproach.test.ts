import { expect, it } from "vitest";
import { approaches } from "../src/components/chat/ConversationApproach";
it("keeps all presets editable within the conversation style and length controls", () => {
  expect(new Set(approaches.map((a) => a.name)).size).toBe(approaches.length);
  for (const a of approaches) {
    expect(a.style.length).toBeLessThanOrEqual(200);
    expect(["Brief", "Balanced", "Detailed"]).toContain(a.length);
  }
});
