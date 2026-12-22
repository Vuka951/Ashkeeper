import { moveLink } from "../../lib/utils/workspaceHistory";
import { boardCandidate, consumeLink } from "./boardDrag";
import { editProject } from "./EditHistory";
import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { type Project } from "../../lib/queries/projects";
import { ROW, ICON } from "../../lib/constants/styles";
import { ArrowLeft, ArrowRight, Plus, X } from "lucide-react";
export type Card = {
  id: string;
  title: string;
  kind: string;
  body?: ReactNode;
};
export default function Board({
  project,
  cards,
}: {
  project: Project;
  cards: Card[];
}) {
  const client = useQueryClient();
  const [expanded, expand] = useState(false);
  const ids = project.board ?? [];
  const [notice, announce] = useState("");
  const save = useMutation({
    mutationFn: async (board: string[]) => {
      await editProject(client, project, { ...project, board });
    },
  });
  return (
    <details
      onToggle={(e) => expand(e.currentTarget.open)}
      className="mt-4 rounded-lg bg-sidebar p-3 text-sm data-[over]:ring-2 data-[over]:ring-ember"
      onDragOver={(e) => {
        if (
          save.isPending ||
          e.currentTarget.closest("fieldset:disabled") ||
          !boardCandidate(e.dataTransfer, project.id)
        )
          return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        e.currentTarget.dataset.over = "yes";
      }}
      onDragLeave={(e) => {
        delete e.currentTarget.dataset.over;
      }}
      onDrop={(e) => {
        const el = e.currentTarget;
        delete el.dataset.over;
        const id = consumeLink(e.dataTransfer, project.id);
        if (!id || save.isPending || el.closest("fieldset:disabled")) return;
        e.preventDefault();
        el.open = true;
        if (!cards.some((c) => c.id === id)) {
          announce("Card unavailable. Reopen this workspace.");
          return;
        }
        if (ids.includes(id)) {
          announce("Already on the board.");
          return;
        }
        announce("");
        save.mutate([...ids, id]);
      }}
    >
      <summary className="cursor-pointer font-semibold">
        Creative board · {ids.length}
      </summary>
      <p className="my-2 text-caption text-muted">
        Drop notes, prompts, chats or documents here. Drag cards or use arrows
        to reorder. Star linked media to keep it.
      </p>
      {notice && (
        <p role="status" className="text-caption text-ember">
          {notice}
        </p>
      )}
      {expanded && (
        <BoardItems
          ids={ids}
          cards={cards}
          busy={save.isPending}
          update={(next) => {
            announce("");
            save.mutate(next);
          }}
        />
      )}
      {save.error && <p role="alert">{String(save.error)}</p>}
    </details>
  );
}

export function BoardItems({
  ids,
  cards,
  busy,
  update,
}: {
  ids: string[];
  cards: Card[];
  busy: boolean;
  update: (ids: string[]) => void;
}) {
  const [source, drag] = useState<string>();
  function move(from: string, to: string) {
    const next = moveLink(ids, from, to);
    if (next) update(next);
  }
  return (
    <fieldset disabled={busy} className="min-w-0">
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
        {ids.map((id, i) => {
          const card = cards.find((c) => c.id === id);
          return (
            <article
              key={id}
              className="min-w-0 rounded-lg border border-line bg-raised p-3 wrap-anywhere"
              draggable={!busy}
              onDragStart={(e) => {
                if (busy || e.currentTarget.closest("fieldset:disabled")) {
                  e.preventDefault();
                  return;
                }
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("application/x-ashkeeper-board", "move");
                drag(id);
              }}
              onDragEnd={() => drag(undefined)}
              onDragOver={(e) => {
                if (
                  source &&
                  !busy &&
                  !e.currentTarget.closest("fieldset:disabled") &&
                  e.dataTransfer.types.includes("application/x-ashkeeper-board")
                ) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                }
              }}
              onDrop={(e) => {
                if (
                  e.currentTarget.closest("fieldset:disabled") ||
                  !e.dataTransfer.types.includes(
                    "application/x-ashkeeper-board",
                  )
                )
                  return;
                e.preventDefault();
                if (!busy && source) move(source, id);
                drag(undefined);
              }}
            >
              <div className="flex flex-wrap items-center justify-between text-caption text-muted">
                {card?.kind ?? "Unavailable"}
                <div className="flex">
                  <button
                    className={ICON}
                    disabled={i === 0}
                    title="Move earlier"
                    aria-label="Move earlier"
                    onClick={() => move(id, ids[i - 1])}
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <button
                    className={ICON}
                    disabled={i === ids.length - 1}
                    title="Move later"
                    aria-label="Move later"
                    onClick={() => move(id, ids[i + 1])}
                  >
                    <ArrowRight size={14} />
                  </button>
                  <button
                    className={ICON}
                    title="Remove from board"
                    aria-label="Remove from board"
                    onClick={() => update(ids.filter((v) => v !== id))}
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
              {card?.body}
              <p className="max-h-28 overflow-auto whitespace-pre-wrap">
                {card?.title}
              </p>
            </article>
          );
        })}
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-ember">Add to board</summary>
        <div className="max-h-52 overflow-auto">
          {cards
            .filter((c) => !ids.includes(c.id))
            .map((c) => (
              <button
                key={c.id}
                className={ROW}
                onClick={() => update([...ids, c.id])}
              >
                <Plus size={14} />
                <span title={c.title} className="truncate">
                  {c.kind} · {c.title}
                </span>
              </button>
            ))}
        </div>
      </details>
    </fieldset>
  );
}
