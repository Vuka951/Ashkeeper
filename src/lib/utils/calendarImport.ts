import { addTasks, taskKey, type ProjectTask } from "./projectTasks";
import type { CalendarEntry } from "./calendarPreview";
import { validDay } from "./taskDate";

export function calendarChoices(
  items: ProjectTask[],
  entries: CalendarEntry[],
  picked: number[],
) {
  const current = new Set(
    items.filter((t) => !t.done).map((t) => taskKey(t.title)),
  );
  const finished = new Set(
    items
      .filter((t) => t.done && t.due)
      .map((t) => t.due + " " + taskKey(t.title)),
  );
  const selected = new Map(picked.map((i) => [taskKey(entries[i].title), i]));
  return entries.map(({ title, due }, i) => {
    const key = taskKey(title);
    if (current.has(key)) return "Already open";
    if (finished.has(due + " " + key)) return "Already completed";
    if (selected.has(key) && selected.get(key) !== i)
      return "Another date selected";
    return "";
  });
}

// Import the reviewed set as a unit. Never overwrite an existing task or
// silently discard a conflicting title.
export function importCalendar(items: ProjectTask[], entries: CalendarEntry[]) {
  if (
    !entries.length ||
    entries.some((e) => !validDay(e.due)) ||
    calendarChoices(
      items,
      entries,
      entries.map((_, i) => i),
    ).some(Boolean)
  )
    throw Error("Review the selected dates and titles again.");
  const next = addTasks(
    items,
    entries.map((e) => e.title),
  );
  return next.map((task, i) =>
    i < items.length ? task : { ...task, due: entries[i - items.length].due },
  );
}
