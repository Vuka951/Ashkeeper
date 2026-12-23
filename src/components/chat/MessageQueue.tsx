import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowUp, Check, Pause, Pencil, Play, X } from "lucide-react";
import { ICON, FIELD, BUTTON } from "../../lib/constants/styles";

import { useQuery } from "@tanstack/react-query";
import { historyOptions } from "../../lib/queries/desktop";
import type { ChatSummary } from "../../lib/types/chat";
import { draftStorage } from "../../lib/queries/privateDrafts";
import {
  followupKey,
  openQueue,
  type QueuedMessage as Item,
} from "../../lib/utils/queuedMessages";

function restore(
  draft: number,
  scope: string,
  chat: string | undefined,
  temporary: boolean,
) {
  const { items, warning, persist } = openQueue(
    draftStorage,
    followupKey(scope, chat, temporary),
  );
  return {
    draft,
    scope,
    temporary,
    persist,
    chat,
    items,
    warning,
    paused: !!items.length,
    edit: undefined as Item | undefined,
    cancelled: undefined as { item: Item; index: number } | undefined,
  };
}

export function useMessageQueue(
  draft: number,
  chat: string | undefined,
  scope: string,
  temporary: boolean,
) {
  const saved = temporary ? undefined : chat;
  const [state, update] = useState(() =>
    restore(draft, scope, saved, temporary),
  );
  // Observe the existing history query without fetching on each draft.
  const recorded = useQuery({
    ...historyOptions,
    enabled: false,
    select: useCallback(
      (rows: ChatSummary[]) => !!saved && rows.some((row) => row.id === saved),
      [saved],
    ),
  }).data;

  const sending = useRef<string | undefined>(undefined);
  const { items: current, paused, edit, cancelled, warning } = state;
  // A new conversation acquires its ID after the first response. Adopt that
  // ID without clearing messages typed while the first creation was running.
  if (
    state.draft !== draft ||
    scope !== state.scope ||
    temporary !== state.temporary ||
    (state.chat && state.chat !== saved)
  ) {
    update(restore(draft, scope, saved, temporary));
  } else if (saved && recorded && !state.chat)
    update({ ...state, chat: saved });
  useLayoutEffect(() => {
    sending.current = undefined;
  }, [scope, draft]);
  useLayoutEffect(() => {
    try {
      state.persist(current, followupKey(scope, state.chat, temporary));
      if (warning && current.length) update((old) => ({ ...old, warning: "" }));
    } catch {
      update((old) => ({
        ...old,
        warning: "Queue not saved. Keep this window open.",
      }));
    }
  }, [state.persist, scope, state.chat, current, temporary]);
  useEffect(() => {
    if (!cancelled) return;
    const timeout = setTimeout(
      () => update((old) => ({ ...old, cancelled: undefined })),
      10000,
    );
    return () => clearTimeout(timeout);
  }, [cancelled]);
  function remove(key: string, cancel = false) {
    update((old) => {
      const index = old.items.findIndex((i) => i.key === key);
      if (index < 0) return old;
      return {
        ...old,
        items: old.items.filter((i) => i.key !== key),
        edit: old.edit?.key === key ? undefined : old.edit,
        cancelled: cancel ? { item: old.items[index], index } : old.cancelled,
      };
    });
  }
  return {
    current,
    head: current[0],
    paused,
    pause: (paused: boolean) => update((old) => ({ ...old, paused })),
    edit,
    change: (edit?: Item) => update((old) => ({ ...old, edit })),
    warning,
    cancelled,
    undo: () => {
      update((old) => {
        if (!old.cancelled) return old;
        const items = [...old.items];
        items.splice(old.cancelled.index, 0, old.cancelled.item);
        return { ...old, items, paused: true, cancelled: undefined };
      });
    },
    enqueue: (text: string) => {
      if (!text.trim()) return;
      const item = { key: crypto.randomUUID(), text: text.trim() };
      update((old) =>
        old.draft === draft && old.scope === scope
          ? { ...old, items: [...old.items, item] }
          : old,
      );
    },
    remove,
    first: (key: string) =>
      update((old) => {
        const target = old.items.find((i) => i.key === key);
        return target
          ? {
              ...old,
              items: [target, ...old.items.filter((i) => i !== target)],
            }
          : old;
      }),
    sending,
    save: () =>
      update((old) => ({
        ...old,
        edit: undefined,
        items: old.items.map((i) =>
          i.key === old.edit?.key && old.edit.text.trim()
            ? { ...i, text: old.edit.text.trim() }
            : i,
        ),
      })),
  };
}

export function MessageQueue({
  model: q,
}: {
  model: ReturnType<typeof useMessageQueue>;
}) {
  if (!q.head && !q.warning && !q.cancelled) return null;
  return (
    <>
      {q.warning && (
        <p role="alert" className="text-sm text-danger">
          {q.warning}
        </p>
      )}
      {q.cancelled && (
        <button
          className={BUTTON + " text-caption min-h-control"}
          title="Restore this follow-up paused"
          onClick={q.undo}
        >
          Undo canceled message
        </button>
      )}
      {q.head && (
        <section aria-label="Queued messages" className="mb-1 text-sm">
          <div className="flex items-center justify-between text-muted">
            <span role="status">
              {q.paused ? "Paused" : "Queued"} · {q.current.length}
            </span>
            <button
              className={ICON}
              title={q.paused ? "Resume messages" : "Pause messages"}
              aria-label={q.paused ? "Resume messages" : "Pause messages"}
              onClick={() => q.pause(!q.paused)}
            >
              {q.paused ? <Play size={15} /> : <Pause size={15} />}
            </button>
          </div>
          <div className="max-h-28 overflow-auto">
            {q.current.map((item, i) =>
              q.edit?.key === item.key ? (
                <form
                  key={item.key}
                  className="flex items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    q.save();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      q.change(undefined);
                    }
                  }}
                >
                  <textarea
                    autoFocus
                    aria-label="Queued message"
                    className={FIELD}
                    value={q.edit.text}
                    onChange={(e) =>
                      q.change({ ...item, text: e.target.value })
                    }
                  />
                  <button
                    className={ICON}
                    disabled={!q.edit.text.trim()}
                    title="Save queued edit"
                    aria-label="Save queued edit"
                  >
                    <Check size={16} />
                  </button>
                  <button
                    className={ICON}
                    type="button"
                    onClick={() => q.change(undefined)}
                    title="Discard edit"
                    aria-label="Discard edit"
                  >
                    <X size={16} />
                  </button>
                </form>
              ) : (
                <div key={item.key} className="flex items-center gap-1">
                  <span className="truncate min-w-0 flex-1" title={item.text}>
                    {item.text}
                  </span>
                  {i > 0 && (
                    <button
                      className={ICON}
                      onClick={() => q.first(item.key)}
                      title="Move to front"
                      aria-label={
                        "Move queued message " + (i + 1) + " to front"
                      }
                    >
                      <ArrowUp size={15} />
                    </button>
                  )}
                  <button
                    className={ICON}
                    title="Edit queued message"
                    aria-label={"Edit queued message " + (i + 1)}
                    onClick={() => q.change(item)}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className={ICON}
                    title="Cancel queued message"
                    aria-label={"Cancel queued message " + (i + 1)}
                    onClick={() => q.remove(item.key, true)}
                  >
                    <X size={15} />
                  </button>
                </div>
              ),
            )}
          </div>
        </section>
      )}{" "}
    </>
  );
}
