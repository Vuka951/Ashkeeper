import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
export default function Load() {
  const { data } = useQuery({
    queryKey: ["resources"],
    queryFn: () =>
      invoke<{ cpu: number; used: number; total: number }>("resources"),
    refetchInterval: 3000,
  });
  return data ? (
    <small className="text-muted" title="Across all running applications">
      CPU {data.cpu}% · RAM {(data.used / 2 ** 30).toFixed(1)} /{" "}
      {Math.round(data.total / 2 ** 30)} GB
    </small>
  ) : null;
}
