import { retain, type Sessions } from "../../lib/utils/workspaceHistory";
import { useMemo, useRef } from "react";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { actions } from "../shared/HistoryActions";
import { BUTTON, CHECKBOX } from "../../lib/constants/styles";
import { readWork, useRecord } from "../../lib/queries/work";
import { projectOptions, type Project } from "../../lib/queries/projects";
import {
  start,
  record,
  step,
  type EditHistory,
} from "../../lib/utils/editHistory";

// Session history is owned by this editor only. Reopening, restoring a
// branch or moving to a different project always starts with a clean stack.
export function useEditableRecord<T>(scope: string, kind: string, initial: T) {
  const source = useRecord<T>(scope, kind, initial);
  const key = JSON.stringify([scope, kind]);
  const history = useRef<{ key: string; state: EditHistory<T> } | undefined>(
    undefined,
  );
  const state =
    history.current?.key === key &&
    history.current.state.present === source.value
      ? history.current.state
      : start(source.value);
  function apply(next: EditHistory<T>) {
    if (!source.ready) return;
    history.current = { key, state: next };
    source.set(next.present);
  }
  return {
    ...source,
    set: (next: T, field?: string) => apply(record(state, next, field)),
    history: actions(
      state,
      kind + " edit",
      (redo) => apply(step(state, redo)),
      !source.ready,
    ),
  };
}

const key = ["session-project-history"] as const;
type History = EditHistory<Project>;
const kind = "project-undo-v1";
const diskKey = (id: string) => [kind, id] as const;
type Saved = {
  token: string;
  past: Project[];
  present: Project | null;
  future: Project[];
};
export function forgetProjectHistory(client: QueryClient, id: string) {
  client.setQueryData<Sessions<Project>>(key, (old) =>
    old?.filter((entry) => entry.id !== id),
  );
  client.removeQueries({ queryKey: diskKey(id) });
}
async function refresh(client: QueryClient, id: string) {
  await Promise.all([
    client.invalidateQueries({ queryKey: projectOptions.queryKey }),
    client.invalidateQueries({ queryKey: diskKey(id) }),
  ]);
}

function remember(client: QueryClient, next: History) {
  client.setQueryData<Sessions<Project>>(key, (previous) =>
    retain(previous ?? [], next.present.id, next),
  );
}
// Tauri expands missing defaults and may reorder properties. Name the
// fields explicitly, including the native lease revision and page order.
function comparable(p: Project) {
  const w = p.workspace;
  return JSON.stringify([
    p.id,
    p.name,
    p.notes_revision,
    p.notes ?? "",
    p.instructions,
    p.prompts ?? "",
    p.shelves,
    p.model ?? "",
    p.canvas,
    p.studio,
    p.board ?? [],
    w?.icon ?? "",
    w?.folder ?? "",
    w?.cover ?? null,
    w?.kind ?? "",
    w?.style ?? "",
    w?.pages?.map((page) => [page.id, page.title, page.text]) ?? [],
  ]);
}
function current(sessions: Sessions<Project> | undefined, p: Project) {
  const history = sessions?.find((item) => item.id === p.id)?.history;
  return history?.present.id === p.id &&
    comparable(p) === comparable(history.present)
    ? history
    : start(p);
}
export async function editProject(
  client: QueryClient,
  previous: Project,
  project: Project,
) {
  const state = current(client.getQueryData<Sessions<Project>>(key), previous);
  await invoke("save_project", { project, expected: previous });
  remember(client, record(state, project, undefined, Date.now(), 8));
  await refresh(client, project.id);
}
type Op = "undo" | "redo" | "enable" | "disable" | "clear";
export function ProjectHistory({
  project,
  disabled = false,
  settings = false,
}: {
  project: Project;
  disabled?: boolean;
  settings?: boolean;
}) {
  const client = useQueryClient();
  const prior = useQuery<Sessions<Project>>({
    queryKey: key,
    queryFn: skipToken,
    enabled: false,
    staleTime: Infinity,
  });
  const disk = useQuery({
    queryKey: diskKey(project.id),
    queryFn: () => readWork<Saved>(project.id, kind),
    staleTime: 0,
    gcTime: 0,
  });
  const saved = disk.data;
  const state = useMemo(() => {
    if (!saved) return current(prior.data, project);
    if (!saved.present || comparable(project) !== comparable(saved.present))
      return start(project);
    return { ...saved, present: project };
  }, [saved, project, prior.data]);
  const change = useMutation({
    mutationFn: async (op: Op) => {
      const move = op === "undo" || op === "redo";
      const next = move ? step(state, op === "redo") : start(project);
      if (next === state) return;
      const undo =
        move && !saved ? undefined : { op, token: saved?.token ?? null };
      await invoke("save_project", {
        project: next.present,
        expected: project,
        undo,
      });
      remember(client, next);
    },
    onSettled: () => refresh(client, project.id),
  });
  const busy =
    disabled || change.isPending || disk.isFetching || disk.isPending;
  if (disk.error)
    return (
      <button
        type="button"
        className={BUTTON}
        onClick={() => void disk.refetch()}
      >
        Retry loading undo
      </button>
    );
  return (
    <>
      {actions(
        state,
        "workspace edit",
        (redo) => change.mutate(redo ? "redo" : "undo"),
        busy,
      )}
      {settings && (
        <details className="text-sm">
          <summary className="cursor-pointer">Undo history</summary>
          <label className="flex items-center gap-2 min-h-control text-ink">
            <input
              className={CHECKBOX}
              type="checkbox"
              checked={!!saved}
              disabled={busy}
              onChange={() => change.mutate(saved ? "disable" : "enable")}
            />
            Keep undo history after restart
          </label>
          <p className="text-caption text-muted max-w-xs">
            Save up to eight edits (2 MB total), including detached notes. Large
            projects may not fit. Changing this clears undo and redo.
          </p>
          {saved && (
            <button
              type="button"
              disabled={busy}
              className={BUTTON + " min-h-control"}
              onClick={() => change.mutate("clear")}
            >
              Clear undo history
            </button>
          )}
        </details>
      )}
      {change.error && <span role="alert">{String(change.error)}</span>}
    </>
  );
}
