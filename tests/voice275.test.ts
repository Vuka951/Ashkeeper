import { expect, vi, test } from "vitest";
import { reviewVoiceTurn } from "../src/lib/utils/reviewVoiceTurn";
test("review every turn except immediate stop and silence", async () => {
  const inspect = vi.fn().mockResolvedValue("updated");
  for (const words of [" ", "Stop listening.", "Please end voice chat"])
    expect(await reviewVoiceTurn(words, true, inspect)).toBeUndefined();
  expect(inspect).not.toHaveBeenCalled();
  expect(await reviewVoiceTurn("open notes", true, inspect)).toBe("updated");
  expect(await reviewVoiceTurn("repeat that", false, inspect)).toBe(
    "repeat that",
  );
  expect(inspect).toHaveBeenCalledOnce();
});
test("discard and a corrected stop never reach the chat", async () => {
  expect(
    await reviewVoiceTurn("send", true, async () => undefined),
  ).toBeUndefined();
  expect(
    await reviewVoiceTurn("send", true, async () => "stop listening"),
  ).toBeUndefined();
});
