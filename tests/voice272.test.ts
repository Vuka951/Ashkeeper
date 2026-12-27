import { test, expect } from "vitest";
import { transcriptReview } from "../src/lib/utils/transcriptReview";
test("approving a nonempty edit sends only the edited words", async () => {
  const review = transcriptReview("wrong");
  review.accept(" ");
  review.accept(" corrected ");
  review.discard();
  expect(await review.result).toBe("corrected");
});
test("disposing a pending review rejects late approval", async () => {
  const review = transcriptReview("draft");
  review.discard();
  review.accept("late");
  expect(await review.result).toBeUndefined();
});
