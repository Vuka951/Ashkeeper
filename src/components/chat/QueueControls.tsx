import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { queueJobs, type QueueGroup } from "../../lib/queries/background";
import { readWork } from "../../lib/queries/work";
import type { PlanRecord } from "../../lib/queries/creative";
import type { Project } from "../../lib/queries/projects";
import { BUTTON, ACTION } from "../../lib/constants/styles";

export default function QueueControls({
  projects,
  record,
  scope,
  start,
  discard,
  disabled,
}: {
  projects: Project[];
  record: PlanRecord;
  scope: string;
  start: (groups: QueueGroup[]) => void;
  discard: () => void;
  disabled: boolean;
}) {
  const [deleting, confirm] = useState(false),
    [expanded, show] = useState(false);
  const [skipped, omit] = useState<string[]>([]);
  const other = useQuery({
    enabled: expanded,
    queryKey: ["review-queues", scope],
    gcTime: 0,
    staleTime: 0,
    queryFn: async () => {
      const groups: QueueGroup[] = [];
      for (const p of [{ id: "", name: "General chats" }, ...projects]) {
        if (p.id === scope) continue;
        const r = await readWork<PlanRecord>(p.id, "pending-plan");
        if (r) groups.push({ scope: p.id, record: r, name: p.name });
      }
      return groups;
    },
  });
  const first = {
    scope,
    record,
    name: projects.find((p) => p.id === scope)?.name ?? "General chats",
  };
  const groups = [first, ...(other.data ?? [])].map((g) => {
    try {
      const pending = queueJobs(g.record).flatMap((j) =>
        j.tasks.slice(j.done.length),
      );
      return { group: g, pending, error: "" };
    } catch (e) {
      return { group: g, pending: [], error: String(e) };
    }
  });
  const selected = groups.filter(
    (g) => g.pending.length && !skipped.includes(g.group.scope),
  );
  const small = BUTTON + " min-h-control";
  if (deleting)
    return (
      <div className="flex flex-wrap gap-3 items-center text-ink">
        Remove this plan? Saved media stays in history.
        <button
          className={small + " text-danger"}
          disabled={disabled}
          onClick={() => {
            confirm(false);
            discard();
          }}
        >
          Discard plan
        </button>
        <button className={small} onClick={() => confirm(false)}>
          Keep
        </button>
      </div>
    );
  return (
    <>
      {!!groups[0].pending.length && (
        <button
          className={small}
          title="Continue local steps in order. Review finished results in this chat."
          disabled={disabled}
          onClick={() => start([first])}
        >
          Run queue in background
        </button>
      )}
      {groups[0].error && (
        <span className="self-center text-muted">{groups[0].error}</span>
      )}
      {projects.length > 0 && (
        <button
          className={small}
          disabled={disabled}
          aria-expanded={expanded}
          onClick={() => show(!expanded)}
        >
          Project queues
        </button>
      )}
      <button
        className={small + " text-muted"}
        disabled={disabled}
        onClick={() => confirm(true)}
      >
        Discard plan
      </button>
      {expanded && (
        <section
          aria-label="Project queues"
          className="w-full space-y-2 bg-raised p-3 rounded-xl text-ink"
        >
          {other.isFetching && <p role="status">Checking queues…</p>}
          {other.error && <p role="alert">{String(other.error)}</p>}
          {groups.map(({ group: g, pending, error }) => (
            <div key={g.scope}>
              <button
                className={small + " aria-pressed:text-ember"}
                disabled={!pending.length}
                aria-pressed={!!pending.length && !skipped.includes(g.scope)}
                onClick={() =>
                  omit(
                    skipped.includes(g.scope)
                      ? skipped.filter((v) => v !== g.scope)
                      : [...skipped, g.scope],
                  )
                }
              >
                {pending.length && !skipped.includes(g.scope) ? "✓ " : ""}
                {g.name} · {pending.length} remaining
              </button>
              {error && <p>{error}</p>}
              {pending.map((t, i) => (
                <p
                  key={i}
                  title={t.prompt}
                  className="truncate text-caption text-muted"
                >
                  {t.type} · {t.prompt}
                </p>
              ))}
            </div>
          ))}
          <button
            className={ACTION}
            disabled={disabled || other.isFetching || !selected.length}
            onClick={() => start(selected.map((g) => g.group))}
          >
            Run selected queues
          </button>
        </section>
      )}
    </>
  );
}
