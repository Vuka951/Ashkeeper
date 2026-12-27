import { expect, test } from "vitest";
import { linkProblem, type Task } from "../src/lib/utils/plan";
import { canRecover, queueJobs } from "../src/lib/queries/background";
const image: Task = { type: "image", seconds: 1, prompt: "harbour" };
const song: Task = { type: "music", seconds: 10, prompt: "score", fromStep: 0 };
test("preflight rejects invalid links before earlier steps execute", () => {
  expect(linkProblem([image, song])).toBeUndefined();
  for (const fromStep of [-1, 0.5, 1, 2, NaN])
    expect(linkProblem([image, { ...song, fromStep }])).toMatch(/Step 2/);
  expect(linkProblem([{ ...image, type: "text" }, song])).toBeTruthy();
  expect(
    linkProblem(
      [image, { ...image, fromStep: 0, edit: true }],
      [{ content: "gone" }],
    ),
  ).toContain("missing");
});
test("checkpoints with missing sources cannot auto-run", () => {
  const job = {
    tasks: [image, song],
    done: [{ content: "gone" }],
    request: "score",
    interrupted: true,
    resumeSteps: true,
    jobId: "x",
  };
  expect(canRecover(job)).toBe(false);
  expect(() => queueJobs(job)).toThrow();
  expect(
    canRecover({
      ...job,
      done: [
        {
          content: "ok",
          media: { id: 5, prompt: "sea", kind: "image", seed: 1 },
        },
      ],
    }),
  ).toBe(true);
});
