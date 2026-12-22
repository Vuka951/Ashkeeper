import { useRef } from "react";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { actions } from "../shared/HistoryActions";
import { useRecord } from "../../lib/queries/work";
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
function current(history: History | undefined, p: Project) {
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
  const state = current(client.getQueryData<History>(key), previous);
  await invoke("save_project", { project, expected: previous });
  // Keep a single active project and bound the cost of large notebooks.
  const limit = Math.min(
    8,
    Math.floor(
      1_000_000 /
        Math.max(
          1,
          JSON.stringify(project).length,
          JSON.stringify(previous).length,
        ),
    ),
  );
  if (!limit) client.removeQueries({ queryKey: key });
  else
    client.setQueryData(
      key,
      record(state, project, undefined, Date.now(), limit),
    );
  await client.invalidateQueries({ queryKey: projectOptions.queryKey });
}
export function ProjectHistory({
  project,
  disabled = false,
}: {
  project: Project;
  disabled?: boolean;
}) {
  const client = useQueryClient();
  const prior = useQuery<History>({
    queryKey: key,
    queryFn: skipToken,
    enabled: false,
    staleTime: Infinity,
  });
  const state = current(prior.data, project);
  const change = useMutation({
    mutationFn: async (redo: boolean) => {
      const next = step(state, redo);
      if (next === state) return;
      await invoke("save_project", {
        project: next.present,
        expected: project,
      });
      client.setQueryData(key, next);
      await client.invalidateQueries({ queryKey: projectOptions.queryKey });
    },
  });
  if (!state.past.length && !state.future.length) return null;
  return (
    <>
      {actions(
        state,
        "workspace edit",
        (redo) => change.mutate(redo),
        disabled || change.isPending,
      )}
      {change.error && <span role="alert">{String(change.error)}</span>}
    </>
  );
}
