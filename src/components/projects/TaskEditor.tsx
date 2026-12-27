import { useState } from "react";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { localDay, validDay } from "../../lib/utils/taskDate";
import type { ProjectTask } from "../../lib/utils/projectTasks";

export default function TaskEditor({
  task,
  submit,
  cancel,
}: {
  task: ProjectTask;
  submit: (task: ProjectTask) => void;
  cancel: () => void;
}) {
  const [due, setDue] = useState(task.due ?? "");
  const invalid = !!due && !validDay(due);
  return (
    <form
      className="space-y-2 border-l border-line pl-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalid) submit({ ...task, due: due || undefined });
      }}
    >
      <label className="block">
        Due date (YYYY-MM-DD)
        <input
          autoFocus
          className={LABELED_FIELD}
          value={due}
          maxLength={10}
          placeholder="No date"
          aria-invalid={invalid}
          onChange={(e) => setDue(e.target.value)}
        />
      </label>
      {invalid && due.length === 10 && (
        <p role="alert">Enter a real calendar date or clear it.</p>
      )}
      <div className="flex items-center gap-3 flex-wrap">
        {(
          [
            [0, "Today"],
            [1, "Tomorrow"],
            [7, "In one week"],
          ] as const
        ).map(([offset, name]) => (
          <button
            key={offset}
            className={BUTTON + " text-ember min-h-control"}
            type="button"
            onClick={() => setDue(localDay(new Date(), offset))}
          >
            {name}
          </button>
        ))}
        <button
          className={BUTTON + " min-h-control"}
          type="button"
          onClick={() => setDue("")}
        >
          Clear date
        </button>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <button className={ACTION} disabled={invalid}>
          Save task
        </button>
        <button
          className={BUTTON + " min-h-control"}
          type="button"
          onClick={cancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
