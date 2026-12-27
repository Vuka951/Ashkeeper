import type { TaskCommand } from "../../lib/utils/taskCommand";
import type { ProjectTask } from "../../lib/utils/projectTasks";
import { agendaAnswer } from "../../lib/utils/agendaAnswer";
import { localDay } from "../../lib/utils/taskDate";

export default function AgendaAnswer({
  items,
  request,
  now,
}: {
  items: ProjectTask[];
  request: Extract<TaskCommand, { kind: "agenda" }>;
  now: Date;
}) {
  const rows = agendaAnswer(items, request.filter, now);
  const byId = new Map(items.map((t) => [t.id, t]));
  return (
    <section className="space-y-3">
      <p>
        {rows.length} {request.filter} · As of {localDay(now)}
      </p>
      <ol className="space-y-2">
        {rows.slice(0, 20).map((task) => {
          const prior = task.after ? byId.get(task.after) : undefined;
          return (
            <li key={task.id} className="wrap-anywhere">
              <strong>{task.title}</strong>
              <p className="text-muted">
                {task.important ? "Priority · " : ""}
                {task.due ?? "No date"}
                {prior && !prior.done ? " · Waiting for " + prior.title : ""}
              </p>
            </li>
          );
        })}
      </ol>
      {rows.length > 20 && (
        <p>Showing the first 20. Open the workspace for the full list.</p>
      )}
      <p className="text-caption text-muted">
        Try /tasks today, /tasks overdue or /task Call Pat tomorrow.
      </p>
    </section>
  );
}
