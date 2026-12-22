import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { ArrowUpRight, CircleCheck, Circle, Undo2 } from "lucide-react";
import { BUTTON, ROW } from "../../lib/constants/styles";
import { flushWork } from "../../lib/queries/work";
import type { Panel } from "../../lib/types/chat";
import type { Task } from "../../lib/utils/plan";
import { CampaignBranches } from "./CampaignBranches";
import type { Entry } from "./World";

export function CampaignReview({
  task,
  change,
}: {
  task: Task;
  change: (fields: Partial<Task>) => void;
}) {
  const proposal = task.campaign;
  return (
    <section className="space-y-2">
      <strong>
        Advance {task.days} {task.days === 1 ? "day" : "days"} · Save event
      </strong>
      {!!proposal?.changes.length && (
        <>
          <p className="text-muted">
            Select any changes to apply with this event.
          </p>
          {proposal.changes.map((c, index) => (
            <button
              key={c.id + ":" + c.field}
              type="button"
              aria-pressed={c.selected}
              className={ROW + " text-left py-2 aria-pressed:bg-hover"}
              title={c.selected ? "Exclude this change" : "Include this change"}
              onClick={() =>
                change({
                  campaign: {
                    ...proposal,
                    changes: proposal.changes.map((v, i) =>
                      i === index ? { ...v, selected: !v.selected } : v,
                    ),
                  },
                })
              }
            >
              {c.selected ? (
                <CircleCheck className="shrink-0 text-ember" size={18} />
              ) : (
                <Circle className="shrink-0 text-muted" size={18} />
              )}
              <span className="min-w-0 wrap-anywhere">
                <span className="block text-ember">
                  {c.name} · {c.field}
                </span>
                <span className="text-muted">{c.before || "Unset"} → </span>
                {c.after}
              </span>
            </button>
          ))}
        </>
      )}
    </section>
  );
}

type Advance = { scope: string; id: string };
export function CampaignUndo(props: Advance) {
  return (
    <>
      <LatestAdvance {...props} />
      <CampaignBranches scope={props.scope} />
    </>
  );
}
function LatestAdvance({ scope, id }: Advance) {
  const [confirming, review] = useState(false);
  const undo = useMutation({
    mutationFn: async () => {
      await flushWork();
      await invoke("undo_advance_world", { scope, id });
      window.dispatchEvent(
        new CustomEvent("campaign-restored", { detail: scope }),
      );
    },
  });
  if (undo.isSuccess)
    return (
      <p role="status" className="text-muted text-sm">
        Campaign advance undone
      </p>
    );
  return (
    <div className="flex items-center flex-wrap gap-3">
      <button
        type="button"
        className={BUTTON + " text-ember min-h-control"}
        disabled={undo.isPending}
        title="Restore the calendar and world together. Available until the next edit."
        onClick={() => (confirming ? undo.mutate() : review(true))}
      >
        <Undo2 size={16} />{" "}
        {confirming ? "Restore previous date and entries" : "Undo advance"}
      </button>
      {confirming && !undo.isPending && (
        <button
          type="button"
          className={BUTTON + " min-h-control"}
          onClick={() => {
            review(false);
            undo.reset();
          }}
        >
          Cancel
        </button>
      )}
      {undo.error && <p role="alert">{String(undo.error)}</p>}
    </div>
  );
}

let target: { scope: string; id: string; expires: number } | undefined;
export function EntryLink({
  scope,
  id,
  open,
}: {
  scope: string;
  id: string;
  open: (panel: Panel) => void;
}) {
  return (
    <button
      type="button"
      title="Open the cited entry in Scene Builder"
      className={BUTTON + " text-ember ml-2"}
      onClick={() => {
        target = { scope, id, expires: Date.now() + 10000 };
        open("workspace");
        window.dispatchEvent(new Event("campaign-entry"));
      }}
    >
      Open entry
      <ArrowUpRight size={14} />
    </button>
  );
}

export function useEntryLink(
  scope: string,
  entries: Entry[],
  ready: boolean,
  move: (id: string) => void,
  search: (s: string) => void,
) {
  const panel = useRef<HTMLDetailsElement>(null);
  const [missing, mark] = useState(false);
  useEffect(() => {
    function navigate() {
      if (
        !ready ||
        !target ||
        target.scope !== scope ||
        target.expires < Date.now() ||
        !panel.current
      )
        return;
      const { id } = target;
      target = undefined;
      const found = entries.some((e) => e.id === id);
      mark(!found);
      search("");
      if (found) move(id);
      panel.current.open = true;
      panel.current.scrollIntoView({ block: "start" });
    }
    navigate();
    window.addEventListener("campaign-entry", navigate);
    return () => window.removeEventListener("campaign-entry", navigate);
  }, [scope, ready, entries, move, search]);
  return { panel, missing };
}
