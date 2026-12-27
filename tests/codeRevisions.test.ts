import { it, expect } from "vitest";
import { original, revise } from "../src/lib/utils/codeRevisions";
import { step } from "../src/lib/utils/editHistory";

it("keeps independent, bounded copies and drops redo after a new change", () => {
  const file = { name: "a.ts", text: "0" };
  let history = original(file);
  for (let i = 1; i < 10; i++) {
    const before = history.present.source.text;
    history = revise(history, String(i), [
      { line: 1, before, after: String(i) },
    ]);
  }
  expect(history.present.previous?.file.text).toBe("8");
  expect(history.past).toHaveLength(4);
  expect(step(step(history, false), true).present).toEqual(history.present);
  const earlier = step(history, false);
  expect(
    revise(earlier, "new", [{ line: 1, before: "8", after: "new" }]).future,
  ).toHaveLength(0);
  expect(file.text).toBe("0");
});
