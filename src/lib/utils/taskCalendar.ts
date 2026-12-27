import { readTaskList, type ProjectTask } from "./projectTasks";

// RFC 5545 content lines use 75 octets, including the continuation space.
// Iterating code points avoids splitting a multi-byte UTF-8 character.
function fold(line: string) {
  let data = "",
    size = 0;
  for (const ch of line) {
    const cp = ch.codePointAt(0)!;
    const width = cp <= 127 ? 1 : cp <= 2047 ? 2 : cp <= 65535 ? 3 : 4;
    if (size + width > 75) {
      data += "\r\n ";
      size = 1;
    }
    size += width;
    data += ch;
  }
  return data;
}

export function taskCalendar(items: ProjectTask[], now = new Date()) {
  // This is a filtered view. A prerequisite can be outside the export,
  // so validate only the fields required to build calendar events.
  readTaskList({
    revision: "",
    items: items.map(({ id, title, due, done }) => ({ id, title, due, done })),
  });
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ashkeeper//Project Tasks//EN",
  ];
  let count = 0;
  for (const task of items) {
    if (task.done || !task.due) continue;
    count++;
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + task.id + "@ashkeeper.local",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + task.due.replaceAll("-", ""),
      "SUMMARY:" + task.title.replace(/[\\;,]/g, "\\$&"),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  if (!count) throw Error("Choose a view with unfinished dated tasks.");
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
