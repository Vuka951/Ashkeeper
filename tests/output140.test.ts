import { expect, test } from "vitest";
import { verifyOutput } from "../src/lib/utils/team";
import type { Task } from "../src/lib/utils/plan";
const task: Task = { type: "image", seconds: 1, prompt: "fox" };
test("descriptions alone cannot complete native tools", () => {
  for (const type of [
    "map",
    "image",
    "sfx",
    "song",
    "music",
    "project",
    "world",
  ] as const)
    expect(() =>
      verifyOutput({ ...task, type }, { content: "success" }),
    ).toThrow(/Incomplete/);
  expect(() =>
    verifyOutput({ ...task, type: "text" }, { content: "  " }),
  ).toThrow();
});
test("verify the recording handed off to the next step", () => {
  const take = {
    id: 1,
    seconds: 10,
    kind: "music" as const,
    seed: 1,
    prompt: "rain",
    analysis: "",
  };
  const media = { ...take, kind: "audio" as const };
  const check = (id: number, seconds: number) =>
    verifyOutput(
      { ...task, type: "music" },
      { content: "ok", audio: [{ ...take, id, seconds }], media },
    );
  expect(() => check(1, 10)).not.toThrow();
  expect(() => check(5, 10)).toThrow();
  expect(() => check(1, NaN)).toThrow();
});
