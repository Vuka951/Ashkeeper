import { expect, test } from "vitest";
import { taskTiming, suggestedDay } from "../src/lib/utils/taskTiming";
const now = new Date(2024, 1, 28, 23, 59);
test("suggest local calendar dates across leap day and same weekdays", () => {
  expect(taskTiming("! Return books by Thursday", now)).toEqual({
    title: "Return books",
    important: true,
    due: "2024-02-29",
  });
  expect(suggestedDay("Wednesday", now)).toBe("2024-03-06");
  expect(taskTiming("Plan a trip due in 2 days", now).due).toBe("2024-03-01");
  expect(taskTiming("Call Pat tomorrow", now).due).toBe("2024-02-29");
  expect(taskTiming("Call Pat on 2025-01-03", now).due).toBe("2025-01-03");
});
test("leave invalid dates and unclear phrases intact", () => {
  for (const title of [
    "Paint by numbers",
    "Due today",
    "Read by 2025-02-29",
    "Read in 366 days",
    "Draft tomorrow by noon",
    "Work Friday",
    "Plan on 02/04/27",
  ])
    expect(taskTiming(title, now)).toEqual({ title, important: false });
});
test("a preposition in the task name does not hide a relative due date", () => {
  expect(taskTiming("Meet on Zoom tomorrow", now)).toMatchObject({
    title: "Meet on Zoom",
    due: "2024-02-29",
  });
});
