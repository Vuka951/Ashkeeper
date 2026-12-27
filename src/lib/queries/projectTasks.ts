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
  return readTaskList(raw === null ? null : JSON.parse(raw));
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
  const save = useMutation({
    scope: { id: JSON.stringify(key) },
    mutationFn: async (change: (items: ProjectTask[]) => ProjectTask[]) => {
      if (!list.data) throw Error("Wait for the task list to load.");
      return commitTasks(scope, list.data, change(list.data.items));
    },
    networkMode: "always",
    gcTime: 0,
    onSuccess: (next) => {
      client.setQueryData(key, next);
    },
    onError: () => client.invalidateQueries({ queryKey: key }),
  });
  return {
    list,
    items: list.data?.items ?? [],
    save,
    busy: list.isFetching || save.isPending,
  };
}
