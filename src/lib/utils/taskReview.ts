import { suggestedDay } from "./taskTiming";
import { taskKey, type ProjectTask } from "./projectTasks";
import type { TaskCommand } from "./taskCommand";
import { toggleTask } from "./taskChanges";
import { checkTaskLinks } from "./taskLinks";
type Review = Extract<TaskCommand, { kind: "status" | "move" }>;

// Require a single exact title in the correct state. Completed tasks
// can share a title, so a fuzzy or first match could change the wrong one.
export function taskReview(
  items: ProjectTask[],
  request: Review,
  now = new Date(),
) {
  const open = request.kind === "move" || request.done;
  const key = taskKey(request.title);
  const matches = items.filter(
    (t) => t.done !== open && taskKey(t.title) === key,
  );
  if (!matches.length)
    return {
      error:
        "No matching " +
        (open ? "open" : "completed") +
        " task. Use its full title.",
    };
  if (matches.length !== 1)
    return {
      error: "Several tasks have this title. Choose one in the workspace.",
    };
  const task = matches[0];
  if (request.kind === "move") {
    const clear = request.when.toLowerCase() === "no date";
    const due = clear ? undefined : suggestedDay(request.when, now);
    if (!clear && !due)
      return {
        error:
          "Choose a real date (YYYY-MM-DD), today, tomorrow, a weekday or no date.",
      };
    if (due === task.due)
      return { error: "This task already has that schedule." };
    return {
      task,
      next: items.map((t) => (t === task ? { ...task, due } : t)),
      label: due ? "Move to " + due : "Remove due date",
    };
  }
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
