import type { ProjectTask } from "./projectTasks";
import { focusTasks } from "./taskFocus";

// Explain *which* later steps give ready work its urgency. A task has
// only one prerequisite, so each descendant is visited at most once.
export function nextStep(items: ProjectTask[]) {
  const first = focusTasks(items)[0];
  if (!first) return;
  const children = new Map<string, ProjectTask[]>();
  for (const task of items)
    if (task.after && !task.done) {
      const group = children.get(task.after) ?? [];
      group.push(task);
      children.set(task.after, group);
    }
  const pending = [first.step];
  const deadlines: ProjectTask[] = [],
    priorities: ProjectTask[] = [];
  for (const task of pending) {
    if (task.due && task.due === first.due) deadlines.push(task);
    if (task.important) priorities.push(task);
    pending.push(...(children.get(task.id) ?? []));
  }
  return {
    ...first,
    deadlines,
    priorities,
    direct: children.get(first.step.id) ?? [],
  };
}
