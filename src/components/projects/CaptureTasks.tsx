import { useState } from "react";
import { taskSuggestions } from "../../lib/utils/taskSuggestions";
import { addTasks, taskKey } from "../../lib/utils/projectTasks";
import { useProjectTasks } from "../../lib/queries/projectTasks";
import { ACTION, BUTTON, CHECKBOX } from "../../lib/constants/styles";
import Sheet from "../shared/Sheet";

export default function CaptureTasks({
  scope,
  reply,
  chat,
  close,
  open,
}: {
  scope: string;
  reply: string;
  chat: string;
  close: () => void;
  open: () => void;
}) {
  const { list, items, save, busy } = useProjectTasks(scope);
  const [linked, link] = useState(false);
  const [choices] = useState(() => taskSuggestions(reply));
  const [selected, select] = useState<string[]>([]);
  const existing = new Set(
    items.filter((t) => !t.done).map((t) => taskKey(t.title)),
  );
  const fresh = choices.filter((t) => !existing.has(taskKey(t)));
  const picked = fresh.filter((t) => selected.includes(t));
  return (
    <Sheet
      title="Project tasks"
      description="Choose list items from this reply to keep in your project. Tasks stay in the project if you delete the chat."
      close={() => {
        if (!save.isPending) close();
      }}
    >
      <div className="space-y-3 text-sm">
        {save.isSuccess ? (
          <p role="status">Saved to project tasks.</p>
        ) : list.error ? (
          <p role="alert">
            Couldn’t load project tasks.{" "}
            <button
              className={BUTTON + " text-ember min-h-control"}
              onClick={() => list.refetch()}
            >
              Retry
            </button>
          </p>
        ) : !list.data ? (
          <p role="status">Reading project tasks…</p>
        ) : !choices.length ? (
          <p>No short list items found. Try asking for a numbered checklist.</p>
        ) : !fresh.length ? (
          <p>These tasks are already open.</p>
        ) : (
          <fieldset disabled={busy} className="min-w-0 space-y-2">
            <legend className="text-muted">
              Up to 24 suggestions · {picked.length} selected
            </legend>
            {fresh.map((title) => (
              <label
                key={title}
                className="flex items-center gap-2 min-h-control"
              >
                <input
                  type="checkbox"
                  className={CHECKBOX}
                  checked={selected.includes(title)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, title]
                        : selected.filter((t) => t !== title),
                    )
                  }
                />
                <span className="min-w-0 wrap-anywhere">{title}</span>
              </label>
            ))}
            <label className="flex items-center gap-2 min-h-control border-t border-line">
              <input
                className={CHECKBOX}
                type="checkbox"
                checked={linked}
                onChange={(e) => link(e.target.checked)}
              />
              Keep a link to this conversation
            </label>
            <div className="flex gap-3 items-center flex-wrap">
              <button
                className={ACTION}
                disabled={!picked.length}
                onClick={() =>
                  save.mutate((rows) =>
                    addTasks(rows, picked, linked ? chat : undefined),
                  )
                }
              >
                Save selected tasks
              </button>
              <button
                className={BUTTON + " min-h-control"}
                onClick={() =>
                  select(picked.length === fresh.length ? [] : fresh)
                }
              >
                {picked.length === fresh.length
                  ? "Clear selection"
                  : "Select all"}
              </button>
            </div>
          </fieldset>
        )}
        {save.error && <p role="alert">{String(save.error)}</p>}
        <button
          className={BUTTON + " min-h-control text-ember"}
          disabled={save.isPending}
          onClick={open}
        >
          Open workspace
        </button>
      </div>
    </Sheet>
  );
}
