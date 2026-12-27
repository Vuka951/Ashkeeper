import { useState } from "react";
import { ACTION, CHECKBOX } from "../../lib/constants/styles";
import { taskWeek, assignDays } from "../../lib/utils/taskWeek";
import { localDay } from "../../lib/utils/taskDate";
import type { ProjectTask } from "../../lib/utils/projectTasks";

export default function TaskWeek({
  items,
  now,
  busy,
  submit,
}: {
  items: ProjectTask[];
  now: Date;
  busy: boolean;
  submit: (change: (rows: ProjectTask[]) => ProjectTask[]) => void;
}) {
  const [ids, select] = useState<string[]>([]);
  const slots = taskWeek(items, now);
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-3">
      <legend>
        Seven days from today · {slots.reduce((count, s) => count + s.count, 0)}{" "}
        open deadlines
      </legend>
      <p className="text-muted">
        Choose dates for ready, undated steps. I’ve suggested one per day at
        most, favouring quieter days and keeping later deadlines in mind.
      </p>
      {slots.map(({ day, count, suggestion }) => (
        <div key={day}>
          <p>
            {day} · {count} due
          </p>
          {suggestion && (
            <label className="flex items-center min-h-control gap-2">
              <input
                type="checkbox"
                className={CHECKBOX}
                checked={ids.includes(suggestion.id)}
                onChange={(e) =>
                  select(
                    e.target.checked
                      ? [...ids, suggestion.id]
                      : ids.filter((id) => id !== suggestion.id),
                  )
                }
              />
              <span className="min-w-0 wrap-anywhere">{suggestion.title}</span>
            </label>
          )}
        </div>
      ))}
      {slots.some((s) => s.suggestion) ? (
        <button
          className={ACTION}
          disabled={!ids.length}
          onClick={() =>
            submit((rows) => {
              if (localDay() !== localDay(now))
                throw Error("The date changed. Reopen this plan.");
              return assignDays(rows, now, ids);
            })
          }
        >
          Set selected dates · {ids.length}
        </button>
      ) : (
        <p>No ready tasks to schedule within these dates.</p>
      )}
    </fieldset>
  );
}
