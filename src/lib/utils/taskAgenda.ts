import { localDay } from "./taskDate";
import type { ProjectTask } from "./projectTasks";

export const agendaViews = [
  "All",
  "Open",
  "Due now",
  "Next 7 days",
  "Undated",
  "Done",
] as const;
export type AgendaView = (typeof agendaViews)[number];

export function taskAgenda(items: ProjectTask[], view: AgendaView, now: Date) {
  const today = localDay(now),
    end = localDay(now, 7);
  return items
    .filter((t) => {
      if (view === "All") return true;
      if (t.done) return view === "Done";
      switch (view) {
        case "Open":
          return true;
        case "Due now":
          return t.due && t.due <= today;
        case "Next 7 days":
          return t.due && t.due > today && t.due <= end;
        case "Undated":
          return !t.due;
        default:
          return false;
      }
    })
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        (a.due === b.due ? 0 : (a.due ?? "~") < (b.due ?? "~") ? -1 : 1),
    );
}
