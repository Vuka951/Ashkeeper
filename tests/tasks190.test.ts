import { test, expect } from "vitest";
import { taskCalendar } from "../src/lib/utils/taskCalendar";
const task = {
  id: "stable-task-1234",
  title: "A, B; C\\D " + "雪😀".repeat(29),
  done: false,
  chat: "secret-chat",
  due: "2028-02-29",
};
test("all-day exports fold at UTF-8 boundaries, escape user text and retain stable IDs without sending invites", () => {
  const text = taskCalendar(
    [
      task,
      { ...task, id: "pending", due: undefined },
      { ...task, id: "finished", done: true },
    ],
    new Date("2026-12-27T18:45:06Z"),
  );
  const lines = text.split("\r\n");
  expect(
    lines.every((line) => new TextEncoder().encode(line).length <= 75),
  ).toBe(true);
  expect(lines).toContain("DTSTAMP:20261227T184506Z");
  expect(lines).toContain("UID:stable-task-1234@ashkeeper.local");
  expect(lines).toContain("DTSTART;VALUE=DATE:20280229");
  expect(text.replaceAll("\r\n ", "")).toContain(
    "SUMMARY:A\\, B\\; C\\\\D " + "雪😀".repeat(29),
  );
  expect(text).not.toMatch(
    /secret-chat|pending|finished|VALARM|ATTENDEE|METHOD/,
  );
  expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
});
test("reject injected properties and malformed or empty exports", () => {
  expect(() => taskCalendar([{ ...task, title: "X\r\nATTENDEE:abc" }])).toThrow(
    "safely",
  );
  expect(() => taskCalendar([{ ...task, id: "X\nUID:abc" }])).toThrow("safely");
  expect(() => taskCalendar([{ ...task, due: "2026-02-29" }])).toThrow(
    "safely",
  );
  expect(() => taskCalendar([{ ...task, done: true }])).toThrow("unfinished");
});

test("a calendar filtered to this week does not require or include earlier prerequisites", () => {
  const data = taskCalendar([{ ...task, after: "another-step" }]);
  expect(data).toContain("BEGIN:VEVENT");
  expect(data).not.toContain("another-step");
});
