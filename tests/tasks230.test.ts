import { expect, test } from "vitest";
import { taskCommand } from "../src/lib/utils/taskCommand";
import {
  calendarChoices,
  importCalendar,
} from "../src/lib/utils/calendarImport";
const event = { title: "Book hall", due: "2030-07-04" };
const task = { ...event, id: "a", done: true };
test("guard repeated import by open title, completed date and explicitly selected duplicate", () => {
  expect(taskCommand("/tasks import")).toEqual({ kind: "calendar" });
  const events = [
    event,
    { ...event, due: "2030-07-05" },
    { ...event, title: "BOOK hall", due: "2030-07-06" },
  ];
  expect(calendarChoices([task], events, [1])).toEqual([
    "Already completed",
    "",
    "Another date selected",
  ]);
  expect(calendarChoices([{ ...task, done: false }], events, [])).toEqual(
    Array(3).fill("Already open"),
  );
  const next = importCalendar([task], [events[2]]);
  expect(next[1]).toMatchObject({ ...events[2], done: false });
  expect(() => importCalendar(next, [events[1]])).toThrow("Review");
  expect(() => importCalendar([], [events[1], events[2]])).toThrow("Review");
});
test("reject invalid dates, obsolete selections, and oversized imports without mutating tasks", () => {
  expect(() => importCalendar([], [{ ...event, due: "2025-02-29" }])).toThrow(
    "Review",
  );
  expect(() => importCalendar([task], [event])).toThrow("Review");
  const full = Array.from({ length: 500 }, (_, i) => ({
    ...task,
    id: String(i),
    title: String(i),
  }));
  expect(() => importCalendar(full, [event])).toThrow("500");
  expect(full).toHaveLength(500);
});
test("keep malformed task commands local", () => {
  expect(taskCommand("/tasks confirm all")).toEqual({ kind: "help" });
});
