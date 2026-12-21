import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { BUTTON } from "../../lib/constants/styles";
import { useState } from "react";
export default function Versions({
  id,
  kind,
  current,
  restore,
}: {
  id: number;
  kind: string;
  current: string[];
  restore?: (s: string) => void;
}) {
  const [open, toggle] = useState(false);
  const versions = useQuery({
    queryKey: ["versions", kind, id],
    enabled: open,
    staleTime: 0,
    queryFn: () =>
      invoke<{ at: number; text: string }[]>("revisions", { kind, id }),
  });
  return (
    <details
      className="text-sm my-3"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary className="cursor-pointer text-ember">Previous versions</summary>
      {versions.error && <p role="alert">{String(versions.error)}</p>}
      {versions.data?.length === 0 && <p>No previous versions.</p>}
      {versions.data?.map((row, i) => {
        const old = JSON.parse(row.text) as string[];
        return (
          <details key={i}>
            <summary className="my-2 cursor-pointer">
              {new Date(row.at * 1000).toLocaleString()}
            </summary>
            <div className="max-h-52 overflow-auto wrap-anywhere">
              {Array.from(
                { length: Math.max(old.length, current.length) },
                (_, j) =>
                  old[j] === current[j] ? null : (
                    <div className="grid grid-cols-2 gap-3 mb-2" key={j}>
                      <p>Before · {old[j]}</p>
                      <p className="text-ember">Now · {current[j]}</p>
                    </div>
                  ),
              )}
            </div>
            {restore && (
              <button
                type="button"
                className={BUTTON}
                onClick={() => restore(old[0])}
              >
                Use previous text
              </button>
            )}
          </details>
        );
      })}
    </details>
  );
}
