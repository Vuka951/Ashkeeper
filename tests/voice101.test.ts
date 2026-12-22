import { test, expect } from "vitest";
import { followupState } from "../src/components/voice/useVoiceFollowup";

const context = { chat: "chat", draft: 5, project: "project", model: "model" };
const pending = { ...context, done: true, expires: 100 };

test("a voice continuation waits for the creation and a successful save", () => {
  expect(
    followupState(
      { ...pending, done: false },
      context,
      "action",
      false,
      false,
      10,
    ),
  ).toBe("wait");
  expect(followupState(pending, context, null, false, true, 10)).toBe("wait");
  expect(followupState(pending, context, null, false, false, 10)).toBe(
    "resume",
  );
});

test("cancel, timeout, loss of focus, failed saves and other panels never resume voice", () => {
  expect(
    followupState({ ...pending, done: false }, context, null, false, false, 10),
  ).toBe("end");
  expect(followupState(pending, context, null, false, false, 100)).toBe("end");
  expect(followupState(pending, context, null, true, false, 10)).toBe("end");
  expect(followupState(pending, context, "canvas", false, false, 10)).toBe(
    "end",
  );
});

test("the continuation belongs to the original draft, project, model and chat", () => {
  for (const change of [
    { draft: 6 },
    { project: "other" },
    { model: "other" },
    { chat: "other" },
    { chat: undefined },
  ]) {
    expect(
      followupState(pending, { ...context, ...change }, null, false, false, 10),
    ).toBe("end");
  }
  const first = { ...pending, chat: undefined };
  expect(
    followupState(
      { ...first, done: false },
      context,
      "action",
      false,
      false,
      10,
    ),
  ).toBe("end");
  expect(followupState(first, context, null, false, false, 10)).toBe("resume");
});
