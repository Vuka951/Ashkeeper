import TaskExport from "./TaskExport";
import { removeCompleted, toggleTask } from "../../lib/utils/taskChanges";
import { focusTasks } from "../../lib/utils/taskFocus";
import type { ChatSummary } from "../../lib/types/chat";
import {
  taskAgenda,
  agendaViews,
  type AgendaView,
} from "../../lib/utils/taskAgenda";
import { localDay } from "../../lib/utils/taskDate";
import TaskEditor from "./TaskEditor";
import { useState, useEffect } from "react";
import {
  ACTION,
  BUTTON,
  CHECKBOX,
  LABELED_FIELD,
} from "../../lib/constants/styles";
import { addTasks, titleLimit, editTask } from "../../lib/utils/projectTasks";
import { useProjectTasks } from "../../lib/queries/projectTasks";

type Props = {
  scope: string;
  insert: (text: string) => void;
  match: (s: string) => boolean;
  chats: ChatSummary[];
  load: (chat: ChatSummary) => void;
};
function TaskBoard({ scope, match, chats, load, insert }: Props) {
  const sources = new Map(
    chats.filter((c) => c.project === scope).map((c) => [c.id, c]),
  );
  const { list, items, save, busy, history } = useProjectTasks(scope);
  const [title, type] = useState("");
  const [editing, edit] = useState("");
  const [view, changeView] = useState<AgendaView | "Focus">("All");
  const [limit, showMore] = useState(40);
  const [now, tick] = useState(() => new Date());
  useEffect(() => {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const refresh = () => tick(new Date());
    const timer = window.setTimeout(
      refresh,
      Math.max(1, next.getTime() - Date.now() + 100),
    );
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [now]);
  const today = localDay(now);
  const focus = view === "Focus" ? focusTasks(items) : [];
  const steps = new Map(focus.map((t) => [t.step.id, t]));
  const shown = (
    view === "Focus" ? focus.map((t) => t.step) : taskAgenda(items, view, now)
  ).filter((t) => match(t.title));
  const lookup = new Map(items.map((t) => [t.id, t]));
  const overdue = items.filter((t) => !t.done && t.due && t.due < today).length;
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
                onSuccess: () => {
                  type("");
                  changeView("All");
                },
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
        <div
          role="group"
          aria-label="Agenda view"
          className="flex items-center gap-x-4 flex-wrap"
        >
          {([...agendaViews, "Focus"] as const).map((name) => (
            <button
              key={name}
              className={
                BUTTON +
                " min-h-control aria-pressed:text-ember aria-pressed:underline"
              }
              aria-pressed={name === view}
              onClick={() => {
                changeView(name);
                showMore(40);
                edit("");
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <p className="text-muted" role="status">
          {items.filter((t) => t.done).length} of {items.length} complete ·{" "}
          {overdue} overdue · {shown.length} matching
        </p>
        <div className="flex items-center gap-x-3 flex-wrap">
          <button
            className={BUTTON + " text-ember min-h-control"}
            disabled={!history.past.length}
            onClick={() => save.mutate("undo", { onSuccess: () => edit("") })}
          >
            Undo task change
          </button>
          <button
            className={BUTTON + " text-ember min-h-control"}
            disabled={!history.future.length}
            onClick={() => save.mutate("redo", { onSuccess: () => edit("") })}
          >
            Redo task change
          </button>
          {view === "Done" && shown.length > 0 && (
            <button
              className={BUTTON + " text-danger min-h-control"}
              onClick={() => {
                if (
                  window.confirm(
                    "Remove all " +
                      shown.length +
                      " matching completed tasks and clear their resolved links?",
                  )
                ) {
                  const ids = new Set(shown.map((t) => t.id));
                  save.mutate((rows) => removeCompleted(rows, ids), {
                    onSuccess: () => edit(""),
                  });
                }
              }}
            >
              Clear matching completed
            </button>
          )}
        </div>
        {view === "Focus" && (
          <p className="text-caption text-muted">
            Ready steps in order of priority and earliest deadline, including
            work that depends on each step.
          </p>
        )}
        {shown.slice(0, limit).map((task) => (
          <div key={task.id} className="space-y-1">
            <div className="flex flex-wrap gap-2 items-center">
              <label className="min-w-0 flex-1 flex items-center gap-2 min-h-control">
                <input
                  className={CHECKBOX}
                  type="checkbox"
                  checked={task.done}
                  disabled={!!task.after && !lookup.get(task.after)?.done}
                  onChange={() =>
                    save.mutate((rows) => toggleTask(rows, task.id))
                  }
                />
                <span
                  className={
                    "min-w-0 wrap-anywhere " +
                    (task.done ? "line-through text-muted" : "")
                  }
                >
                  {task.important && (
                    <span className="text-ember">Priority · </span>
                  )}
                  {task.title}
                </span>
              </label>
              <button
                className={BUTTON + " min-h-control text-ember"}
                aria-label={"Edit task " + task.title}
                aria-expanded={editing === task.id}
                onClick={() => edit(editing === task.id ? "" : task.id)}
              >
                {!task.done && task.due && task.due < today ? "Overdue · " : ""}
                {task.due === today ? "Today" : (task.due ?? "Edit")}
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
            {!!steps.get(task.id)?.unlocks && (
              <p className="text-caption text-muted">
                Needed for {steps.get(task.id)?.unlocks} more
                {steps.get(task.id)?.important ? " · Priority" : ""}
                {steps.get(task.id)?.due
                  ? " · Earliest due " + steps.get(task.id)?.due
                  : ""}
              </p>
            )}
            {task.after && (
              <p className="text-caption text-muted wrap-anywhere">
                {lookup.get(task.after)?.done ? "After" : "Waiting for"} ·{" "}
                {lookup.get(task.after)?.title}
              </p>
            )}
            {task.chat &&
              (sources.has(task.chat) ? (
                <button
                  className={
                    BUTTON + " text-muted min-h-control text-left wrap-anywhere"
                  }
                  onClick={() => load(sources.get(task.chat!)!)}
                >
                  Source · {sources.get(task.chat)?.title}
                </button>
              ) : (
                <p className="text-muted text-caption">
                  Source chat unavailable
                </p>
              ))}
            {editing === task.id && (
              <TaskEditor
                key={JSON.stringify(task)}
                task={task}
                items={items}
                cancel={() => edit("")}
                submit={(next) =>
                  save.mutate((rows) => editTask(rows, task, next), {
                    onSuccess: () => edit(""),
                  })
                }
              />
            )}
          </div>
        ))}
        {shown.length > limit && (
          <button
            className={BUTTON + " text-ember min-h-control"}
            onClick={() => showMore(limit + 40)}
          >
            Show more tasks
          </button>
        )}
        <p className="text-muted text-caption">
          In a saved project chat, try /tasks next, /tasks week or /tasks
          import. See /tasks help for more.
        </p>
        <TaskExport tasks={shown} insert={insert} />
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

export default function ProjectTasks(props: Props) {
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
