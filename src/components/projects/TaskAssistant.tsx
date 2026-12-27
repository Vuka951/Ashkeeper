import TaskHelp from "./TaskHelp";
import { lazy, useState } from "react";
import TaskWeek from "./TaskWeek";
import TaskReview from "./TaskReview";
import AgendaAnswer from "./AgendaAnswer";
import { taskTiming } from "../../lib/utils/taskTiming";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import type { TaskCommand } from "../../lib/utils/taskCommand";
import {
  addTasks,
  titleLimit,
  type ProjectTask,
} from "../../lib/utils/projectTasks";
import { useProjectTasks } from "../../lib/queries/projectTasks";
import Sheet from "../shared/Sheet";
import TaskEditor from "./TaskEditor";

const CalendarPreview = lazy(() => import("./CalendarPreview"));

export default function TaskAssistant({
  scope,
  name,
  request,
  close,
  finish,
}: {
  scope: string;
  name: string;
  request: TaskCommand;
  close: () => void;
  finish: (workspace: boolean, clear: boolean) => void;
}) {
  const { items, list, busy, save } = useProjectTasks(scope);
  const [now] = useState(() => new Date());
  const draft =
    request.kind === "add" ? taskTiming(request.title, now) : undefined;
  const answered =
    save.isSuccess || (list.isSuccess && request.kind === "agenda");
  function add(task: ProjectTask) {
    save.mutate((rows) => {
      const next = addTasks(rows, [task.title]);
      const last = next.at(-1)!;
      next[next.length - 1] = {
        ...last,
        important: task.important,
        due: task.due,
        after: task.after,
      };
      return next;
    });
  }
  return (
    <Sheet
      title="Project tasks"
      description={
        name +
        " · Local review. No chat message, notification or calendar changes."
      }
      close={() => {
        if (answered) finish(false, true);
        else if (!save.isPending) close();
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
        ) : request.kind === "help" ? (
          <TaskHelp />
        ) : request.kind === "calendar" ? (
          <CalendarPreview
            key={list.data.revision}
            items={items}
            busy={busy}
            submit={save.mutate}
          />
        ) : request.kind === "week" ? (
          <TaskWeek
            key={list.data.revision}
            items={items}
            busy={busy}
            submit={save.mutate}
            now={now}
          />
        ) : request.kind === "agenda" ? (
          <AgendaAnswer request={request} items={items} now={now} />
        ) : request.kind === "status" || request.kind === "move" ? (
          <TaskReview
            now={now}
            request={request}
            items={items}
            busy={busy}
            submit={save.mutate}
          />
        ) : !draft || draft.title.length > titleLimit ? (
          <p role="alert">Shorten the task title to 240 characters or fewer.</p>
        ) : (
          <fieldset className="min-w-0" disabled={busy}>
            <TaskEditor
              task={{ id: "", ...draft, done: false }}
              items={items}
              cancel={close}
              submit={add}
            />
          </fieldset>
        )}
        {save.error && <p role="alert">{String(save.error)}</p>}
        {save.isPending && <p role="status">Saving tasks…</p>}
        <div className="flex items-center flex-wrap gap-3">
          {answered && (
            <button className={ACTION} onClick={() => finish(false, true)}>
              Back to chat
            </button>
          )}
          <button
            className={BUTTON + " min-h-control text-ember"}
            disabled={save.isPending}
            onClick={() => finish(true, answered)}
          >
            Open workspace
          </button>
        </div>
      </div>
    </Sheet>
  );
}
