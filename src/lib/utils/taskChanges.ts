import { record, step, type EditHistory } from "./editHistory";
import { taskKey, type ProjectTask } from "./projectTasks";

export type TaskChange =
  "undo" | "redo" | ((rows: ProjectTask[]) => ProjectTask[]);
export function applyTaskChange(
  history: EditHistory<ProjectTask[]>,
  change: TaskChange,
) {
  const updated =
    typeof change === "function"
      ? record(history, change(history.present))
      : step(history, change === "redo");
  if (updated === history) throw Error("No saved task change to restore.");
  return updated;
}

export function removeCompleted(rows: ProjectTask[], ids: Set<string>) {
  const finished = new Set(
    rows.filter((t) => t.done && ids.has(t.id)).map((t) => t.id),
  );
  return rows
    .filter((t) => !finished.has(t.id))
    .map((t) =>
      t.after && finished.has(t.after) ? { ...t, after: undefined } : t,
    );
}
export function toggleTask(rows: ProjectTask[], id: string) {
  const current = rows.find((t) => t.id === id);
  if (!current) throw Error("Task unavailable.");
  if (
    current.done &&
    rows.some((t) => !t.done && taskKey(t.title) === taskKey(current.title))
  )
    throw Error("Another task with this name is already open.");
  return rows.map((t) => (t === current ? { ...t, done: !t.done } : t));
}
