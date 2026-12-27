import { localDay, validDay } from "./taskDate";

const weekdays = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
export function suggestedDay(words: string, now: Date) {
  const value = words.trim().toLowerCase();
  if (validDay(value)) return value;
  if (value === "today" || value === "tomorrow")
    return localDay(now, value === "today" ? 0 : 1);
  const offset = /^in ([1-9]\d{0,2}) days?$/.exec(value);
  if (offset && Number(offset[1]) <= 365)
    return localDay(now, Number(offset[1]));
  const weekday = weekdays.indexOf(value);
  if (weekday !== -1)
    return localDay(now, (weekday + 7 - now.getDay()) % 7 || 7);
}

// Keep ambiguous or invalid suffixes intact. Resolve dates once when
// the reviewer opens, never on a keystroke or an asynchronous retry.
export function taskTiming(text: string, now: Date) {
  const important = text.startsWith("! ") && text.trim().length > 1;
  const title = important ? text.slice(2).trim() : text;
  const explicit = /^(.*) (?:due |by |on )(.+)$/i.exec(title);
  const relative = /^(.*) (today|tomorrow|in [1-9]\d{0,2} days?)$/i.exec(title);
  for (const match of [explicit, relative]) {
    if (!match) continue;
    const due = suggestedDay(match[2], now);
    const name = match[1].trim();
    if (due && name && !/^(?:due|by|on)$/i.test(name))
      return { title: name, important, due };
  }
  return { title, important };
}
