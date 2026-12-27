import { validDay } from "./taskDate";
import { titleLimit } from "./projectTasks";

export type CalendarEntry = { title: string; due: string };
const bytes = 512 * 1024;
const invalid = "Choose a complete iCalendar file with one VCALENDAR.";

// Deliberately support only plain all-day starts. Ignore alarms, files,
// contacts, links and descriptions. Never interpret embedded instructions.
function event(lines: string[]): CalendarEntry | undefined {
  let title: string | undefined, due: string | undefined;
  for (const line of lines) {
    const name = line.split(/[;:]/, 1)[0].toUpperCase();
    if (
      [
        "EXDATE",
        "EXRULE",
        "RDATE",
        "RRULE",
        "RECURRENCE-ID",
        "ATTENDEE",
        "ORGANIZER",
      ].includes(name)
    )
      return;
    if (name === "STATUS" && !/^STATUS:(?:CONFIRMED|TENTATIVE)$/i.test(line))
      return;
    if (name === "DTSTART") {
      const date = /^DTSTART;VALUE=DATE:(\d{4})(\d\d)(\d\d)$/i.exec(line);
      if (!date || due !== undefined) return;
      due = date.slice(1).join("-");
    }
    if (name === "SUMMARY") {
      const text = /^SUMMARY(?:;LANGUAGE=[a-z0-9-]+)?:(.*)$/i.exec(line)?.[1];
      if (
        !text ||
        title !== undefined ||
        /\\(?![\\;,])/.test(text.replaceAll("\\\\", ""))
      )
        return;
      title = text.replace(/\\([\\;,])/g, "$1").trim();
    }
  }
  if (
    !title ||
    title.length > titleLimit ||
    /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(
      title,
    ) ||
    !due ||
    !validDay(due)
  )
    return;
  return { title, due };
}

export function previewCalendar(input: string) {
  if (input.length > bytes) throw Error("Choose a calendar up to 512 KiB.");
  const lines = input
    .replace(/^\uFEFF/, "")
    .replace(/\r?\n[ \t]/g, "")
    .split(/\r?\n/)
    .filter(Boolean);
  if (lines.length > 15000) throw Error("Choose a smaller calendar.");
  if (
    lines.shift()?.toUpperCase() !== "BEGIN:VCALENDAR" ||
    lines.pop()?.toUpperCase() !== "END:VCALENDAR"
  )
    throw Error(invalid);
  const stack: string[] = [];
  const entries: CalendarEntry[] = [];
  let data: string[] = [];
  let skipped = 0;
  let versionSeen = false;
  for (const line of lines) {
    if (line.length > 16384 || /[\u0000\r]/.test(line)) throw Error(invalid);
    const boundary = /^(BEGIN|END):([a-z0-9-]+)$/i.exec(line);
    if (boundary) {
      const kind = boundary[2].toUpperCase();
      if (kind === "VCALENDAR") throw Error(invalid);
      if (boundary[1].toUpperCase() === "BEGIN") {
        if (stack.length >= 4 || (kind === "VEVENT" && stack.length > 0))
          throw Error(invalid);
        stack.push(kind);
      } else {
        if (stack.pop() !== kind) throw Error(invalid);
        if (kind === "VEVENT") {
          const entry = event(data);
          if (entry) entries.push(entry);
          else skipped++;
          data = [];
          if (entries.length + skipped > 500)
            throw Error("Choose a file with up to 500 events.");
        }
      }
      continue;
    }
    if (!stack.length && /^VERSION[;:]/i.test(line)) {
      if (versionSeen || !/^VERSION:2\.0$/i.test(line))
        throw Error("Choose an iCalendar 2.0 file.");
      versionSeen = true;
    }
    if (!line.includes(":") || /^(?:BEGIN|END)[;:]/i.test(line))
      throw Error(invalid);
    if (
      !stack.length &&
      /^METHOD[;:]/i.test(line) &&
      !/^METHOD:PUBLISH$/i.test(line)
    )
      throw Error("Invitations and meeting updates are unsupported.");
    if (stack.length === 1 && stack[0] === "VEVENT") data.push(line);
  }
  if (stack.length || !versionSeen) throw Error(invalid);
  return { entries, skipped };
}

export async function readCalendar(file: File) {
  if (!/\.ics$/i.test(file.name) || file.size > bytes)
    throw Error("Choose an .ics file up to 512 KiB.");
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
  } catch {
    throw Error("Couldn’t read this file. Choose a UTF-8 calendar.");
  }
  return previewCalendar(text);
}
