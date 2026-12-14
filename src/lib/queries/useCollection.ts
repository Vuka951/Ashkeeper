import type { Command } from "../utils/plan";
import { invoke } from "@tauri-apps/api/core";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import type { Cinder, Workflow } from "../types/chat";
type Collections = { commands: Command; cinders: Cinder; workflows: Workflow };
export function useCollection<K extends keyof Collections>(name: K) {
  type Item = Collections[K];
  const client = useQueryClient();
  const queryKey = ["collection", name];
  const query = useQuery({
    queryKey,
    queryFn: () => invoke<Item[]>("load_collection", { name }),
  });
  const save = useMutation({
    mutationFn: (items: Item[]) =>
      invoke<void>("save_collection", { name, items }),
    onSuccess: (_, items) => {
      client.setQueryData(queryKey, items);
    },
  });
  return {
    items: query.data ?? [],
    loading: query.isPending,
    failed: query.isError,
    retry: query.refetch,
    save,
  };
}
