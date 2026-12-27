import { localDay } from "./taskDate";
import { focusTasks } from "./taskFocus";
import type { ProjectTask } from "./projectTasks";

export function taskWeek(items: ProjectTask[], now: Date) {
  const slots = Array.from({ length: 7 }, (_, i) => ({
    day: localDay(now, i),
    count: 0,
    suggestion: undefined as ProjectTask | undefined,
  }));
  for (const task of items)
    if (!task.done && task.due) {
      const slot = slots.find((t) => t.day === task.due);
      if (slot) slot.count++;
    }
  // Prefer quieter dates, breaking ties in calendar order. Never propose
  // a date later than an inherited deadline or shift existing dates.
  for (const { step, due } of focusTasks(items)) {
    if (step.due) continue;
    const best = slots
      .filter((s) => !s.suggestion && (!due || s.day <= due))
      .sort((a, b) => a.count - b.count)[0];
    if (best) best.suggestion = step;
  }
  return slots;
}

export function assignDays(items: ProjectTask[], now: Date, ids: string[]) {
  const dates = new Map<string, string>();
  for (const { day, suggestion } of taskWeek(items, now))
    if (suggestion && ids.includes(suggestion.id))
      dates.set(suggestion.id, day);
  if (!dates.size || dates.size !== ids.length)
    throw Error("Review your weekly plan again.");
  return items.map((task) =>
    dates.has(task.id) ? { ...task, due: dates.get(task.id) } : task,
  );
}
