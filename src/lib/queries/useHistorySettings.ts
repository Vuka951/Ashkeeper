import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
type Preferences = {
  limit: number;
  favourites: number[];
  groups: Record<number, string[]>;
};
type Change =
  | { type: "collections"; id: number; names: string[] }
  | { type: "limit"; value: number }
  | { type: "favourite"; id: number; value: boolean };
export function useHistorySettings(
  library: "studio" | "canvas",
  enabled: boolean,
) {
  const client = useQueryClient();
  const queryKey = ["history-settings", library];
  const query = useQuery({
    queryKey,
    enabled,
    queryFn: () => invoke<Preferences>("history_preferences", { library }),
  });
  const change = useMutation({
    mutationFn: (change: Change) =>
      invoke<Preferences>("update_history", { library, change }),
    onSuccess: (data) => client.setQueryData(queryKey, data),
  });
  const favourites = new Set(query.data?.favourites);
  return {
    library,
    groups: query.data?.groups ?? {},
    limit: query.data?.limit ?? 20,
    has: (id: number) => favourites.has(id),
    saving: change.isPending,
    busy: change.isPending || !query.data,
    error: query.error || change.error,
    change: change.mutate,
  };
}
export type Settings = ReturnType<typeof useHistorySettings>;
