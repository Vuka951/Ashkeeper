import type { ProjectTask } from "./projectTasks";

// Starting at the leaves, propagate the earliest open deadline towards
// prerequisites. Avoid recursion and repeated scans of a shared chain.
export function taskSchedule(items: ProjectTask[]) {
  const open = items.filter((t) => !t.done);
  const byId = new Map(open.map((t) => [t.id, t]));
  const children = new Map<string, number>();
  for (const t of open)
    if (t.after) children.set(t.after, (children.get(t.after) ?? 0) + 1);
  const queue = open.filter((t) => !children.has(t.id));
  const deadlines = new Map<string, ProjectTask & { due: string }>();
  for (const t of queue) {
    const prior = t.after ? byId.get(t.after) : undefined;
    if (!prior) continue;
    const inherited = deadlines.get(t.id);
    const earliest =
      t.due && (!inherited || t.due <= inherited.due)
        ? { ...t, due: t.due }
        : inherited;
    const known = deadlines.get(prior.id);
    if (earliest && (!known || earliest.due < known.due))
      deadlines.set(prior.id, earliest);
    const left = children.get(prior.id)! - 1;
    children.set(prior.id, left);
    if (left === 0) queue.push(prior);
  }
  return open
    .flatMap((task) => {
      const target = deadlines.get(task.id);
      return target && (!task.due || task.due > target.due)
        ? [{ task, target }]
        : [];
    })
    .sort((a, b) => a.target.due.localeCompare(b.target.due));
}
