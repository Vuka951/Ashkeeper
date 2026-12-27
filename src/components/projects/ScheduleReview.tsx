import type { ProjectTask } from "../../lib/utils/projectTasks";
import { taskSchedule } from "../../lib/utils/taskSchedule";

export default function ScheduleReview({
  items,
  affected,
}: {
  items: ProjectTask[];
  affected?: string;
}) {
  const warnings = taskSchedule(items).filter(
    ({ task, target }) =>
      !affected || task.id === affected || target.id === affected,
  );
  if (!warnings.length)
    return affected ? null : (
      <p>No undated or late prerequisites found for open dated tasks.</p>
    );
  return (
    <div className="space-y-2 wrap-anywhere">
      <p>
        {affected ? "After this change" : "Schedule review"} · {warnings.length}{" "}
        prerequisites to check
      </p>
      <ul className="space-y-2">
        {warnings.slice(0, affected ? 3 : 20).map(({ task, target }) => (
          <li key={task.id}>
            <strong>{task.title}</strong> · {task.due ?? "No date"}
            <br />
            Needed for {target.title} by {target.due}
          </li>
        ))}
      </ul>
      {warnings.length > (affected ? 3 : 20) && (
        <p>Showing the earliest deadlines first.</p>
      )}
      <p className="text-muted text-caption">
        Check these dates in the workspace or use /tasks move Title to
        YYYY-MM-DD. Other tasks keep their dates.
      </p>
    </div>
  );
}
