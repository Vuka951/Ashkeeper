import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { GitBranch, Undo2 } from "lucide-react";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import { flushWork } from "../../lib/queries/work";
import {
  dateName,
  initialCalendar,
  type Calendar,
} from "../../lib/utils/world";

type Branch = {
  id: string;
  name: string;
  undo: boolean;
  time: number;
  count: number;
  entries: string[];
  calendar: { value: Calendar } | null;
};

export function CampaignBranches({
  scope,
  entry,
  expanded = false,
}: {
  expanded?: boolean;
  scope: string;
  entry?: string;
}) {
  const [open, toggle] = useState(false);
  if (expanded) return <BranchList key={scope} scope={scope} entry={entry} />;
  return (
    <details
      className="min-w-0 space-y-2 text-sm"
      onToggle={(e) => {
        if (e.target === e.currentTarget) toggle(e.currentTarget.open);
      }}
    >
      <summary
        className="cursor-pointer text-ember"
        title="Save a copy of the calendar and world together, or return to an earlier one"
      >
        Campaign branches
      </summary>
      {open && <BranchList key={scope} scope={scope} entry={entry} />}
    </details>
  );
}

function BranchList({ scope, entry }: { scope: string; entry?: string }) {
  const cache = useQueryClient();
  const key = ["campaign-branches", scope];
  const [confirm, review] = useState<string>();
  const list = useQuery({
    queryKey: key,
    queryFn: () =>
      invoke<Branch[]>("campaign_branches", { scope, action: "list" }),
  });
  const update = useMutation({
    mutationFn: async (branch?: string) => {
      if (branch)
        window.dispatchEvent(
          new CustomEvent("campaign-switch", { detail: { scope, busy: true } }),
        );
      try {
        await flushWork();
        await cache.cancelQueries({ queryKey: key });
        const data = await invoke<Branch[]>("campaign_branches", {
          scope,
          action: branch ? "restore" : "save",
          id: branch ?? entry,
        });
        cache.setQueryData(key, data);
        if (branch)
          window.dispatchEvent(
            new CustomEvent("campaign-restored", { detail: scope }),
          );
      } finally {
        if (branch)
          window.dispatchEvent(
            new CustomEvent("campaign-switch", {
              detail: { scope, busy: false },
            }),
          );
      }
    },
    onSuccess: () => review(undefined),
  });
  return (
    <fieldset
      className="min-w-0 space-y-2"
      disabled={update.isPending || list.isPending}
    >
      <button
        type="button"
        className={BUTTON + " text-ember min-h-control"}
        title="Name this branch after the selected or most recent entry and save the current calendar and world"
        onClick={() => update.mutate(undefined)}
      >
        <GitBranch size={16} /> Save branch
      </button>
      {update.isSuccess && (
        <p role="status">
          {update.variables
            ? "Restored. Your previous campaign is saved below."
            : "Branch saved."}
        </p>
      )}
      {(list.error || update.error) && (
        <p role="alert">{String(list.error || update.error)}</p>
      )}
      <div className="max-h-64 overflow-auto">
        {list.data?.map((b) => (
          <details
            key={b.id}
            className="space-y-2 py-2 wrap-anywhere"
            onToggle={(e) => {
              if (!e.currentTarget.open && confirm === b.id) review(undefined);
            }}
          >
            <summary className="cursor-pointer" title="Preview this branch">
              {b.undo && "Before restore · "}
              {b.name} · {b.count} {b.count === 1 ? "entry" : "entries"}
              <span className="block text-caption text-muted">
                {dateName(b.calendar?.value ?? initialCalendar)} ·{" "}
                {new Date(b.time * 1000).toLocaleString()}
              </span>
            </summary>
            {!!b.entries.length && (
              <p className="text-muted">
                {b.entries.join(" · ")}
                {b.count > b.entries.length && " …"}
              </p>
            )}
            {confirm === b.id ? (
              <div className="flex flex-wrap gap-3">
                <p>
                  Replace the calendar and world? Your current version will
                  become a new branch.
                </p>
                <button
                  type="button"
                  className={ACTION}
                  onClick={() => update.mutate(b.id)}
                >
                  Confirm restore
                </button>
                <button
                  type="button"
                  className={BUTTON}
                  onClick={() => review(undefined)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={BUTTON + " min-h-control text-ember"}
                title="Review before switching to this calendar and world"
                onClick={() => review(b.id)}
              >
                <Undo2 size={16} /> Restore branch
              </button>
            )}
          </details>
        ))}
      </div>
    </fieldset>
  );
}
