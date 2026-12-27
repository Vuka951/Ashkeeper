import { useState } from "react";
import { start, type EditHistory } from "../utils/editHistory";
import { applyTaskChange, type TaskChange } from "../utils/taskChanges";
import { invoke } from "@tauri-apps/api/core";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  readTaskList,
  type ProjectTask,
  type TaskList,
} from "../utils/projectTasks";

const kind = "project-tasks-v1";
export async function fetchTasks(scope: string) {
  if (!scope) throw Error("Choose a project first.");
  const raw = await invoke<string | null>("workspace_record", {
    scope,
    kind,
    data: null,
  });
  if (raw === null) return readTaskList(null);
  const data: unknown = JSON.parse(raw);
  if (data === null)
    throw Error("This project task list could not be read safely.");
  return readTaskList(data);
}

// All editors use the same per-project mutation scope. Read again inside
// the serial queue to reject stale edits from another mounted view.
export async function commitTasks(
  scope: string,
  before: TaskList,
  items: ProjectTask[],
) {
  const next = readTaskList({ revision: crypto.randomUUID(), items });
  if ((await fetchTasks(scope)).revision !== before.revision)
    throw Error("The task list changed. Review it and try again.");
  await invoke("workspace_record", { scope, kind, data: JSON.stringify(next) });
  return next;
}
export function useProjectTasks(scope: string) {
  const key = [kind, scope];
  const client = useQueryClient();
  const list = useQuery({
    queryKey: key,
    queryFn: () => fetchTasks(scope),
    networkMode: "always",
    gcTime: 0,
    retry: false,
    staleTime: Infinity,
  });
  const [saved, remember] = useState<{
    revision: string;
    history: EditHistory<ProjectTask[]>;
  }>();
  const history =
    saved && saved.revision === list.data?.revision
      ? saved.history
      : start(list.data?.items ?? []);
  const write = useMutation({
    scope: { id: JSON.stringify(key) },
    mutationFn: async ({
      before,
      change,
      base,
    }: {
      before: TaskList;
      change: TaskChange;
      base: EditHistory<ProjectTask[]>;
    }) => {
      const history = applyTaskChange(base, change);
      const next = await commitTasks(scope, before, history.present);
      return { next, history };
    },
    networkMode: "always",
    gcTime: 0,
    onSuccess: ({ next, history }) => {
      client.setQueryData(key, next);
      remember({ revision: next.revision, history });
    },
    onError: () => client.invalidateQueries({ queryKey: key }),
  });
  const busy = list.isFetching || write.isPending;
  return {
    list,
    items: list.data?.items ?? [],
    busy,
    history,
    save: {
      error: write.error,
      isPending: write.isPending,
      isSuccess: write.isSuccess,
      mutate(change: TaskChange, options?: { onSuccess: () => void }) {
        if (!busy && list.data)
          write.mutate({ before: list.data, base: history, change }, options);
      },
    },
  };
}
