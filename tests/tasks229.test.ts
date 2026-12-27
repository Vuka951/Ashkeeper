import { expect, test, vi } from "vitest";
import { taskCalendar } from "../src/lib/utils/taskCalendar";
import {
  previewCalendar,
  readCalendar,
} from "../src/lib/utils/calendarPreview";
const calendar = (data: string) =>
  "BEGIN:VCALENDAR\nVERSION:2.0\n" + data + "\nEND:VCALENDAR";
const event = (extra: string) =>
  "BEGIN:VEVENT\nSUMMARY:Hello\nDTSTART;VALUE=DATE:20280229\n" +
  extra +
  "\nEND:VEVENT";
test("round-trip folded Unicode and escaped titles while discarding unrelated fields", () => {
  const task = {
    id: "stable",
    title: "A \\ B, c; " + "😀".repeat(75),
    done: false,
    due: "2028-02-29",
  };
  expect(previewCalendar(taskCalendar([task])).entries).toEqual([
    { title: task.title, due: task.due },
  ]);
  const data = calendar(
    event(
      "ATTACH:https://example.invalid\nBEGIN:VALARM\nSUMMARY:Hidden\nEND:VALARM",
    ),
  );
  expect(previewCalendar(data)).toEqual({
    entries: [{ title: "Hello", due: task.due }],
    skipped: 0,
  });
});
test("skip ambiguous, timed, repeated, cancelled and meeting events", () => {
  const unsafe = [
    "RRULE:FREQ=DAILY",
    "ATTENDEE:abc",
    "STATUS:CANCELLED",
    "SUMMARY:Extra",
    "DTSTART:20280101T010000Z",
  ].map(event);
  unsafe.push(
    event("").replace("20280229", "20280230"),
    event("").replace("Hello", "Two\\nLines"),
  );
  expect(previewCalendar(calendar(unsafe.join("\n")))).toEqual({
    entries: [],
    skipped: 7,
  });
});
test("fail closed for incomplete, oversized, unreadable or active calendars", async () => {
  for (const input of [
    "",
    calendar("BEGIN:VEVENT"),
    calendar("METHOD:REQUEST"),
    calendar(
      event("").repeat(501).replaceAll("END:VEVENTBEGIN", "END:VEVENT\nBEGIN"),
    ),
    "X".repeat(524289),
  ])
    expect(() => previewCalendar(input)).toThrow();
  const file = { name: "a.ics", size: 524289, arrayBuffer: vi.fn() };
  await expect(readCalendar(file as unknown as File)).rejects.toThrow("512");
  expect(file.arrayBuffer).not.toHaveBeenCalled();
  file.size = 1;
  file.arrayBuffer.mockResolvedValue(new Uint8Array([255]));
  await expect(readCalendar(file as unknown as File)).rejects.toThrow("UTF-8");
});
test("reject omitted, conflicting and unsupported calendar versions", () => {
  for (const version of ["", "VERSION:2.0\nVERSION:2.0", "VERSION:1.0"])
    expect(() =>
      previewCalendar(calendar(event("")).replace("VERSION:2.0", version)),
    ).toThrow();
});
