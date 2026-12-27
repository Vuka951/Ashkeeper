import type { AgendaFilter } from "./taskCommand";
import type { ProjectTask } from "./projectTasks";
import { taskAgenda } from "./taskAgenda";
import { localDay } from "./taskDate";

export function agendaAnswer(
  items: ProjectTask[],
  filter: AgendaFilter,
  now: Date,
) {
  const rows = taskAgenda(items, filter === "done" ? "Done" : "Open", now);
  const today = localDay(now),
    tomorrow = localDay(now, 1);
  return rows.filter((t) => {
    switch (filter) {
      case "today":
        return t.due === today;
      case "tomorrow":
        return t.due === tomorrow;
      case "overdue":
        return t.due && t.due < today;
      case "undated":
        return !t.due;
      default:
        return true;
    }
  });
}
