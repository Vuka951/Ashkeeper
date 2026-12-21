import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { BUTTON } from "../../lib/constants/styles";
import { flushWork } from "../../lib/queries/work";
export default function Restore<T>({
  scope,
  kind,
  apply,
}: {
  scope: string;
  kind: string;
  apply: (v: T) => unknown;
}) {
  const [rows, list] = useState<{ at: number; text: string }[]>(),
    [error, fail] = useState("");
  async function run(task: () => Promise<unknown>) {
    try {
      fail("");
      await task();
    } catch (e) {
      fail(String(e));
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open)
          void run(async () => {
            await flushWork();
            list(
              await invoke("revisions", {
                kind: JSON.stringify([scope, kind]),
                id: 0,
              }),
            );
          });
        else list(undefined);
      }}
    >
      <summary className="text-ember cursor-pointer">
        Restore earlier {kind.split(":")[0]}
      </summary>
      {rows?.length === 0 && "No earlier saves yet."}
      {rows?.map((row, i) => (
        <button
          type="button"
          className={BUTTON}
          key={i}
          onClick={() => {
            if (confirm("Replace the current version with this save?"))
              void run(async () => apply(JSON.parse(row.text)));
          }}
        >
          Restore {new Date(row.at * 1000).toLocaleString()} · {i + 1}
        </button>
      ))}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
