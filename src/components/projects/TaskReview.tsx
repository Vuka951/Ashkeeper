import ScheduleReview from "./ScheduleReview";
import { ACTION } from "../../lib/constants/styles";
import type { TaskCommand } from "../../lib/utils/taskCommand";
import type { ProjectTask } from "../../lib/utils/projectTasks";
import { taskReview } from "../../lib/utils/taskReview";
export default function TaskReview({
  request,
  now,
  items,
  busy,
  submit,
}: {
  request: Extract<TaskCommand, { kind: "status" | "move" }>;
  now: Date;
  items: ProjectTask[];
  busy: boolean;
  submit: (change: (rows: ProjectTask[]) => ProjectTask[]) => void;
}) {
  const review = taskReview(items, request, now);
  if (!review.next) return <p role="alert">{review.error}</p>;
  return (
    <div className="space-y-3 wrap-anywhere">
      <p>
        <strong>{review.task.title}</strong> · {review.task.due ?? "No date"}
      </p>
      {request.kind === "move" && (
        <ScheduleReview items={review.next} affected={review.task.id} />
      )}
      <button
        className={ACTION}
        disabled={busy}
        onClick={() =>
          submit((rows) => {
            if (rows !== items)
              throw Error("The task list changed. Review it and try again.");
            return review.next;
          })
        }
      >
        {review.label}
      </button>
    </div>
  );
}
