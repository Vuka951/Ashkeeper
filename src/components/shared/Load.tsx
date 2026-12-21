import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
export default function Load() {
  const { data } = useQuery({
    queryKey: ["resources"],
    queryFn: () =>
      invoke<{
        engines?: { name: string; bytes: number }[];
        cpu: number;
        used: number;
        total: number;
      }>("resources"),
    refetchInterval: 3000,
  });
  return data ? (
    <small className="text-muted" title="Across all running applications">
      CPU {data.cpu}% · RAM {(data.used / 2 ** 30).toFixed(1)} /{" "}
      {Math.round(data.total / 2 ** 30)} GB
      {data.engines?.map((v, i) => (
        <span key={i} className="block">
          {v.name} · {Math.round(v.bytes / 2 ** 20)} MB
        </span>
      ))}
      {data.used > data.total * 0.9 && (
        <span role="alert">
          Memory is almost full. Close unused apps before generating.
        </span>
      )}
    </small>
  ) : null;
}
