import type { ProjectTask } from "./projectTasks";

// Each task can wait for one other task. Walk each chain once and fail
// closed when restored data has a cycle, missing target or impossible state.
export function checkTaskLinks(items: ProjectTask[]) {
  const lookup = new Map(items.map((t) => [t.id, t]));
  const confirmed = new Set<string>();
  for (const task of items) {
    const path = new Set<string>();
    let at = task;
    while (at.after !== undefined && !confirmed.has(at.id)) {
      const prior = lookup.get(at.after);
      if (!prior)
        throw Error(
          "A task still depends on this item. Clear its prerequisite first.",
        );
      if (path.has(at.id))
        throw Error("These tasks would depend on each other.");
      if (at.done && !prior.done)
        throw Error(
          "Complete the prerequisite first, or reopen its finished follow-up.",
        );
      path.add(at.id);
      at = prior;
    }
    for (const id of path) confirmed.add(id);
  }
}
export function prerequisites(items: ProjectTask[], task: ProjectTask) {
  const children = new Map<string, string[]>();
  for (const item of items)
    if (item.after) {
      const list = children.get(item.after) ?? [];
      list.push(item.id);
      children.set(item.after, list);
    }
  const downstream = new Set([task.id]);
  for (const id of downstream)
    for (const child of children.get(id) ?? []) downstream.add(child);
  return items.filter((t) => !downstream.has(t.id) && (!task.done || t.done));
}
