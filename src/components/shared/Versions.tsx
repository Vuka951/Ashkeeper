import { useQuery } from "@tanstack/react-query";
import { BUTTON } from "../../lib/constants/styles";
import { useState } from "react";
import {
  revisionData,
  revisionIndex,
  type Revision,
} from "../../lib/queries/versions";
type Props = {
  id: number;
  kind: string;
  current: string[];
  restore?: (s: string) => void;
};
export default function Versions(props: Props) {
  const { kind, id } = props;
  const [open, toggle] = useState(false);
  const versions = useQuery({
    queryKey: ["versions", kind, id],
    enabled: open,
    staleTime: 0,
    gcTime: 0,
    queryFn: () => revisionIndex(kind, id),
  });
  return (
    <details
      className="text-sm my-3"
      onToggle={(e) => {
        if (e.target === e.currentTarget) toggle(e.currentTarget.open);
      }}
    >
      <summary className="cursor-pointer text-ember">Previous versions</summary>
      {versions.error && <p role="alert">{String(versions.error)}</p>}
      {versions.data?.length === 0 && <p>No previous versions.</p>}
      {open &&
        versions.data?.map((row) => (
          <Version key={row.version} row={row} {...props} />
        ))}
    </details>
  );
}
function Version({ row, ...props }: Props & { row: Revision }) {
  const [open, toggle] = useState(false);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary className="my-2 cursor-pointer">
        {new Date(row.at * 1000).toLocaleString()}
      </summary>
      {open && <Changes version={row.version} {...props} />}
    </details>
  );
}
function Changes({
  version,
  kind,
  id,
  current,
  restore,
}: Props & { version: number }) {
  const { data: old, error } = useQuery({
    queryKey: ["version", kind, id, version],
    queryFn: () => revisionData<string[]>(kind, id, version),
    gcTime: 0,
  });
  if (error) return <p role="alert">{String(error)}</p>;
  if (!old) return <p role="status">Loading…</p>;
  return (
    <>
      <div className="max-h-52 overflow-auto wrap-anywhere">
        {Array.from({ length: Math.max(old.length, current.length) }, (_, j) =>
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
    </>
  );
}
