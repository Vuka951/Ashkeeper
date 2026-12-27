import type { ProjectTask } from "./projectTasks";

// A priority or deadline on a blocked task belongs to the first unfinished
// step it can advance. Rank only actionable work and never change task dates.
export function focusTasks(items: ProjectTask[]) {
  const lookup = new Map(items.map((t) => [t.id, t]));
  const roots = new Map<string, ProjectTask>();
  const ranked = new Map<
    string,
    { step: ProjectTask; important: boolean; due?: string; unlocks: number }
  >();
  for (const task of items) {
    if (task.done) continue;
    let at = task;
    const path = new Set<string>();
    while (at.after && !roots.has(at.id)) {
      const next = lookup.get(at.after);
      if (!next || next.done) break;
      if (path.has(at.id)) throw Error("Circular task prerequisite.");
      path.add(at.id);
      at = next;
    }
    const step = roots.get(at.id) ?? at;
    for (const id of path) roots.set(id, step);
    const item = ranked.get(step.id) ?? { step, important: false, unlocks: 0 };
    item.important ||= !!task.important;
    if (task.due && (!item.due || item.due > task.due)) item.due = task.due;
    if (task.id !== step.id) item.unlocks++;
    ranked.set(step.id, item);
  }
  return [...ranked.values()].sort(
    (a, b) =>
      Number(b.important) - Number(a.important) ||
      (a.due === b.due
        ? b.unlocks - a.unlocks
        : (a.due ?? "~") < (b.due ?? "~")
          ? -1
          : 1),
  );
}
