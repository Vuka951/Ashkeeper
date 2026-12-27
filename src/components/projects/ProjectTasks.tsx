import TaskEditor from "./TaskEditor";
import { useState } from "react";
import {
  ACTION,
  BUTTON,
  CHECKBOX,
  LABELED_FIELD,
} from "../../lib/constants/styles";
import { addTasks, titleLimit } from "../../lib/utils/projectTasks";
import { useProjectTasks } from "../../lib/queries/projectTasks";

function TaskBoard({
  scope,
  match,
}: {
  scope: string;
  match: (s: string) => boolean;
}) {
  const { list, items, save, busy } = useProjectTasks(scope);
  const [title, type] = useState("");
  const [editing, edit] = useState("");
  const shown = items.filter((t) => match(t.title));
  if (list.error)
    return (
      <div role="alert">
        Couldn’t load project tasks.{" "}
        <button
          className={BUTTON + " text-ember min-h-control"}
          onClick={() => list.refetch()}
        >
          Retry
        </button>
      </div>
    );
  if (!list.data) return <p role="status">Reading project tasks…</p>;
  return (
    <section aria-label="Task list" className="space-y-2">
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <form
          className="flex items-end flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (title.trim() && !busy)
              save.mutate((rows) => addTasks(rows, [title]), {
                onSuccess: () => type(""),
              });
          }}
        >
          <label className="min-w-0 flex-1 basis-44">
            New task
            <input
              className={LABELED_FIELD}
              value={title}
              maxLength={titleLimit}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <button className={ACTION} disabled={!title.trim()}>
            Add task
          </button>
        </form>
        <p className="text-muted">
          {items.filter((t) => t.done).length} of {items.length} complete
        </p>
        {shown.map((task) => (
          <div key={task.id} className="space-y-1">
            <div className="flex flex-wrap gap-2 items-center">
              <label className="min-w-0 flex-1 flex items-center gap-2 min-h-control">
                <input
                  className={CHECKBOX}
                  type="checkbox"
                  checked={task.done}
                  onChange={() =>
                    save.mutate((rows) =>
                      rows.map((t) =>
                        t.id === task.id ? { ...task, done: !task.done } : t,
                      ),
                    )
                  }
                />
                <span
                  className={
                    "min-w-0 wrap-anywhere " +
                    (task.done ? "line-through text-muted" : "")
                  }
                >
                  {task.title}
                </span>
              </label>
              <button
                className={BUTTON + " min-h-control text-ember"}
                aria-label={"Edit task " + task.title}
                aria-expanded={editing === task.id}
                onClick={() => edit(editing === task.id ? "" : task.id)}
              >
                {task.due ?? "Set date"}
              </button>
              <button
                className={BUTTON + " min-h-control text-muted"}
                aria-label={"Remove task " + task.title}
                onClick={() => {
                  if (window.confirm("Remove this task from the project?"))
                    save.mutate((rows) => rows.filter((t) => t.id !== task.id));
                }}
              >
                Remove
              </button>
            </div>
            {editing === task.id && (
              <TaskEditor
                task={task}
                cancel={() => edit("")}
                submit={(next) =>
                  save.mutate(
                    (rows) => rows.map((t) => (t.id === task.id ? next : t)),
                    { onSuccess: () => edit("") },
                  )
                }
              />
            )}
          </div>
        ))}
      </fieldset>
      {save.error && (
        <p role="alert" className="text-danger">
          {String(save.error)}
        </p>
      )}
      {save.isPending && <p role="status">Saving tasks…</p>}
    </section>
  );
}

export default function ProjectTasks(props: {
  scope: string;
  match: (s: string) => boolean;
}) {
  const [expanded, show] = useState(false);
  return (
    <details
      className="my-4 space-y-3 text-sm"
      onToggle={(e) => {
        if (e.target === e.currentTarget) show(e.currentTarget.open);
      }}
    >
      <summary className="cursor-pointer text-ember">Project tasks</summary>
      {expanded && <TaskBoard {...props} />}
    </details>
  );
}
