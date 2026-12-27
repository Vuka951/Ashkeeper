import { useState } from "react";
import {
  ACTION,
  BUTTON,
  CHECKBOX,
  LABELED_FIELD,
} from "../../lib/constants/styles";
import { localDay, validDay } from "../../lib/utils/taskDate";
import { titleLimit, type ProjectTask } from "../../lib/utils/projectTasks";

export default function TaskEditor({
  task,
  submit,
  cancel,
}: {
  task: ProjectTask;
  submit: (task: ProjectTask) => void;
  cancel: () => void;
}) {
  const [title, type] = useState(task.title);
  const [linked, link] = useState(!!task.chat);
  const [due, setDue] = useState(task.due ?? "");
  const invalid = !!due && !validDay(due);
  return (
    <form
      className="space-y-2 border-l border-line pl-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalid && title.trim())
          submit({
            ...task,
            title,
            chat: linked ? task.chat : undefined,
            due: due || undefined,
          });
      }}
    >
      <label className="block">
        Task title
        <input
          autoFocus
          className={LABELED_FIELD}
          value={title}
          maxLength={titleLimit}
          onChange={(e) => type(e.target.value)}
        />
      </label>
      {task.chat && (
        <label className="flex items-center gap-2 min-h-control">
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={linked}
            onChange={(e) => link(e.target.checked)}
          />
          Keep source chat link
        </label>
      )}
      <label className="block">
        Due date (YYYY-MM-DD)
        <input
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
        <button className={ACTION} disabled={invalid || !title.trim()}>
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
