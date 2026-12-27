import { taskKey, type ProjectTask } from "./projectTasks";
import type { TaskCommand } from "./taskCommand";
import { toggleTask } from "./taskChanges";
import { checkTaskLinks } from "./taskLinks";
type Review = Extract<TaskCommand, { kind: "status" }>;

// Require a single exact title in the correct state. Completed tasks
// can share a title, so a fuzzy or first match could change the wrong one.
export function taskReview(items: ProjectTask[], request: Review) {
  const key = taskKey(request.title);
  const matches = items.filter(
    (t) => t.done !== request.done && taskKey(t.title) === key,
  );
  if (!matches.length)
    return {
      error:
        "No matching " +
        (request.done ? "open" : "completed") +
        " task. Use its full title.",
    };
  if (matches.length !== 1)
    return {
      error: "Several tasks have this title. Choose one in the workspace.",
    };
  const task = matches[0];
  try {
    const next = toggleTask(items, task.id);
    checkTaskLinks(next);
    return {
      task,
      next,
      label: request.done ? "Mark complete" : "Reopen task",
    };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "This change is unavailable.",
    };
  }
}
