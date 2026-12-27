import { useMemo, useState } from "react";
import { ROW } from "../../lib/constants/styles";
import { worldIssues } from "../../lib/utils/worldIssues";
import type { Entry } from "./World";

export default function WorldIssues({
  entries,
  current,
  update,
  move,
}: {
  entries: Entry[];
  current: Entry;
  update: (data: Partial<Entry>) => void;
  move: (id: string) => void;
}) {
  const [open, show] = useState(false);
  const issues = useMemo(
    () => (open ? worldIssues(entries) : []),
    [open, entries],
  );
  const repair = issues.find((issue) => issue.entry === current)?.repair;
  return (
    <details
      className="my-2 space-y-1"
      onToggle={(e) => show(e.currentTarget.open)}
    >
      <summary className="cursor-pointer text-ember">
        Check names and links
      </summary>
      {repair && Object.keys(repair).length > 0 && (
        <button
          className={ROW + " text-danger!"}
          onClick={() => {
            if (
              window.confirm(
                "Remove invalid links, parent references and map pins from this entry? You can undo this change.",
              )
            )
              update(repair);
          }}
        >
          Remove invalid references from this entry
        </button>
      )}
      {open &&
        (issues.length ? (
          <div className="max-h-60 overflow-auto">
            {issues.map(({ entry, reasons }) => (
              <button
                key={entry.id}
                className={ROW + " text-left"}
                onClick={() => move(entry.id)}
              >
                <span className="min-w-0 wrap-anywhere">
                  {entry.name || entry.type}
                  <span className="block text-caption text-muted">
                    {reasons.join(" · ")}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p role="status" className="text-muted">
            No broken links, map pins or duplicate names found.
          </p>
        ))}
    </details>
  );
}
