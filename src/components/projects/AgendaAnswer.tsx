import ScheduleReview from "./ScheduleReview";
import { nextStep } from "../../lib/utils/taskPath";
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
  if (request.filter === "review") return <ScheduleReview items={items} />;
  if (request.filter === "next") {
    const next = nextStep(items);
    if (!next) return <p>All caught up. There are no open project tasks.</p>;
    return (
      <section className="space-y-2 wrap-anywhere">
        <p>
          Start with <strong>{next.step.title}</strong>. You can work on it now.
        </p>
        {next.important && <p>Priority · {next.priorities[0].title}</p>}
        {next.due && (
          <p>
            Earliest deadline · {next.deadlines[0].title} · {next.due}
          </p>
        )}
        {next.unlocks > 0 ? (
          <p>
            This step helps unblock {next.unlocks} more. Next in line ·{" "}
            {next.direct
              .slice(0, 3)
              .map((t) => t.title)
              .join(", ")}
            {next.direct.length > 3 ? "…" : ""}
          </p>
        ) : (
          <p>No open tasks depend on it.</p>
        )}
        <p className="text-muted text-caption">
          I checked priority, then deadlines, then how many steps each task
          unlocks. Ties follow project order.
        </p>
      </section>
    );
  }
  const rows = agendaAnswer(items, request.filter, now);
  const label = {
    open: "Open tasks",
    today: "Due today",
    tomorrow: "Due tomorrow",
    overdue: "Overdue",
    undated: "Undated",
    done: "Completed",
  }[request.filter];
  const byId = new Map(items.map((t) => [t.id, t]));
  return (
    <section className="space-y-3">
      <p>
        {label} · {rows.length} · As of {localDay(now)}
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
        Try /tasks next, /tasks overdue or /task Call Pat tomorrow.
      </p>
    </section>
  );
}
