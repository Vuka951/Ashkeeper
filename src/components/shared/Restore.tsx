import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BUTTON } from "../../lib/constants/styles";
import { flushWork } from "../../lib/queries/work";
import { revisionIndex, revisionData } from "../../lib/queries/versions";
export default function Restore<T>({
  scope,
  kind,
  apply,
}: {
  scope: string;
  kind: string;
  apply: (v: T) => unknown;
}) {
  const [open, toggle] = useState(false);
  const record = JSON.stringify([scope, kind]);
  const index = useQuery({
    queryKey: ["versions", record, 0],
    enabled: open,
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      await flushWork();
      return revisionIndex(record, 0);
    },
  });
  const restore = useMutation({
    mutationFn: async (version: number) => {
      await apply(await revisionData<T>(record, 0, version));
    },
  });
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary className="text-ember cursor-pointer">
        Restore earlier {kind.split(":")[0]}
      </summary>
      {open && (
        <>
          {index.data?.length === 0 && "No earlier saves yet."}
          {index.data?.map((row, i) => (
            <button
              type="button"
              className={BUTTON}
              key={row.version}
              disabled={restore.isPending || index.isFetching}
              onClick={() => {
                if (confirm("Replace the current version with this save?"))
                  restore.mutate(row.version);
              }}
            >
              Restore {new Date(row.at * 1000).toLocaleString()} · {i + 1}
            </button>
          ))}
          {(index.error || restore.error) && (
            <p role="alert">{String(index.error || restore.error)}</p>
          )}
        </>
      )}
    </details>
  );
}
