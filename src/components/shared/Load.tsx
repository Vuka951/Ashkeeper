import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { Cpu, MemoryStick, Pause, Play, RotateCw } from "lucide-react";
import { ICON } from "../../lib/constants/styles";

type Resources = {
  engines?: { name: string; bytes: number }[];
  cpu: number;
  used: number;
  total: number;
};
function percent(value: number) {
  return Math.min(100, Math.max(0, Math.round(value)));
}

export default function Load({ detailed = false }: { detailed?: boolean }) {
  const [paused, pause] = useState(false);
  const { data, error, refetch, isFetching, dataUpdatedAt } = useQuery({
    queryKey: ["resources"],
    queryFn: () => invoke<Resources>("resources"),
    refetchInterval: (query) => (paused || query.state.error ? false : 5000),
    enabled: !paused,
    retry: false,
    staleTime: 4500,
    refetchIntervalInBackground: false,
  });
  const [history, record] = useState<
    { cpu: number; ram: number; at: number }[]
  >([]);
  useEffect(() => {
    if (!detailed || !data?.total || error) return;
    const point = {
      cpu: percent(data.cpu),
      ram: percent((100 * data.used) / data.total),
      at: dataUpdatedAt,
    };
    record((samples) =>
      samples.at(-1)?.at === point.at
        ? samples
        : [...samples.slice(-23), point],
    );
  }, [data, dataUpdatedAt, detailed, error]);
  if (error || !data || !data.total)
    return detailed ? (
      <div className="text-sm text-muted">
        {error || data ? (
          <>
            Monitor unavailable{" "}
            <button
              className={ICON}
              title="Retry"
              aria-label="Retry monitor"
              onClick={() => void refetch()}
            >
              <RotateCw size={16} />
            </button>
          </>
        ) : (
          "Reading system load…"
        )}
      </div>
    ) : null;
  const cpu = percent(data.cpu),
    ram = percent((100 * data.used) / data.total);
  const capacity =
    (data.used / 2 ** 30).toFixed(1) +
    " / " +
    (data.total / 2 ** 30).toFixed(1) +
    " GiB";
  const high = data.used > data.total * 0.9;
  const engines = [...(data.engines ?? [])].sort((a, b) => b.bytes - a.bytes);
  const engineLabels = engines.map(
    (v) => v.name + " · " + Math.round(v.bytes / 2 ** 20) + " MiB",
  );
  if (!detailed)
    return (
      <span
        className={
          "inline-flex gap-2 text-caption tabular-nums " +
          (high ? "text-danger" : "text-muted")
        }
        title={["All apps · RAM " + capacity, ...engineLabels].join("\n")}
      >
        <span>CPU {cpu}%</span>
        <span>RAM {ram}%</span>
        {high && <span className="sr-only">Memory is almost full.</span>}
      </span>
    );
  return (
    <section
      aria-label="System monitor"
      className="rounded-xl bg-sidebar p-3 text-caption tabular-nums"
    >
      <div className="flex items-center justify-between text-muted">
        <span>All apps · {new Date(dataUpdatedAt).toLocaleTimeString()}</span>
        <button
          className={ICON}
          title={
            paused
              ? "Resume updates every 5 seconds"
              : "Pause automatic refresh"
          }
          aria-label={paused ? "Resume monitor" : "Pause monitor"}
          onClick={() => pause(!paused)}
        >
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
        <button
          className={ICON}
          title="Read current system load"
          aria-label="Refresh monitor"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          <RotateCw size={16} />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            ["CPU", Cpu, cpu, "Processor usage"],
            ["RAM", MemoryStick, ram, capacity],
          ] as const
        ).map(([name, Glyph, value, detail]) => (
          <div key={name} title={detail} className="space-y-1">
            <div className="flex items-center gap-1">
              <Glyph size={16} />
              {name}
              <strong className="ml-auto">{value}%</strong>
            </div>
            <div
              role="meter"
              aria-label={name}
              aria-valuenow={value}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 overflow-hidden rounded-full bg-edge"
            >
              <div
                className={
                  "h-full " +
                  (name === "CPU"
                    ? "bg-lilac"
                    : high
                      ? "bg-danger"
                      : "bg-success")
                }
                style={{ width: value + "%" }}
              />
            </div>
            <svg
              viewBox="0 0 120 24"
              preserveAspectRatio="none"
              className={
                "w-full h-8 " +
                (name === "CPU"
                  ? "text-lilac"
                  : high
                    ? "text-danger"
                    : "text-success")
              }
              role="img"
              aria-label={name + " history"}
            >
              <title>
                {name} · Last {history.length} readings · peak{" "}
                {Math.max(
                  value,
                  ...history.map((p) => (name === "CPU" ? p.cpu : p.ram)),
                )}
                %
              </title>
              {history.map((point, i) => {
                const h = Math.max(
                  1,
                  (name === "CPU" ? point.cpu : point.ram) * 0.24,
                );
                return (
                  <rect
                    key={point.at}
                    x={120 - (history.length - i) * 5}
                    y={24 - h}
                    width={4}
                    height={h}
                    rx={1}
                    fill="currentColor"
                    opacity={0.45 + ((i + 1) / history.length) * 0.55}
                  />
                );
              })}
            </svg>
            <div className="text-muted">{detail}</div>
          </div>
        ))}
      </div>
      {high && (
        <p className="mt-2 text-danger">
          Memory is almost full. Close unused apps before generating.
        </p>
      )}
      {engines.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {engines.map((engine, i) => (
            <li
              className="flex justify-between gap-2 py-1"
              key={i}
              title={engineLabels[i]}
            >
              <span className="truncate">{engine.name}</span>
              <span
                aria-hidden="true"
                className="flex-1 self-center bg-edge rounded-full overflow-hidden h-1"
              >
                <span
                  className="block h-full bg-ember"
                  style={{
                    width: percent((100 * engine.bytes) / data.total) + "%",
                  }}
                />
              </span>
              <span className="shrink-0">
                {Math.round(engine.bytes / 2 ** 20)} MiB
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
