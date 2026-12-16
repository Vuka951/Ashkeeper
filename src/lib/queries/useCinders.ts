import { invoke } from "@tauri-apps/api/core";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import type { Cinder } from "../types/chat";

export function useCinders() {
  const client = useQueryClient();
  const queryKey = ["cinders"];
  const query = useQuery({
    queryKey,
    queryFn: () => invoke<Cinder[]>("load_cinders"),
  });
  const save = useMutation({
    mutationFn: (items: Cinder[]) => invoke<void>("save_cinders", { items }),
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
