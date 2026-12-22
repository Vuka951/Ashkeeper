import { useEffect, useRef, useState } from "react";
import { ArrowUp, Check, Pause, Pencil, Play, X } from "lucide-react";
import { ICON, FIELD } from "../../lib/constants/styles";

type Item = {
  key: string;
  text: string;
  draft: number;
  chat?: string;
  scope: string;
};
export function useMessageQueue(
  draft: number,
  chat: string | undefined,
  scope: string,
  temporary: boolean,
) {
  const [items, set] = useState<Item[]>([]);
  const [paused, pause] = useState(false);
  const [edit, change] = useState<Item>();
  const current = items.filter(
    (i) =>
      i.scope === scope && (i.draft === draft || (!!chat && i.chat === chat)),
  );
  const head = current[0];
  const sending = useRef<string | undefined>(undefined);
  useEffect(() => {
    change(undefined);
    pause(false);
    sending.current = undefined;
    set((old) => old.filter((i) => i.draft === draft || i.chat));
  }, [draft, scope]);
  useEffect(() => {
    if (chat && !temporary)
      set((old) =>
        old.map((i) =>
          i.draft === draft && i.scope === scope && !i.chat
            ? { ...i, chat }
            : i,
        ),
      );
  }, [draft, scope, chat, temporary]);
  function enqueue(text: string) {
    if (text.trim())
      set((old) => [
        ...old,
        {
          text: text.trim(),
          key: crypto.randomUUID(),
          draft,
          chat: temporary ? undefined : chat,
          scope,
        },
      ]);
  }
  function remove(key: string) {
    set((old) => old.filter((i) => i.key !== key));
    if (edit?.key === key) change(undefined);
  }
  function first(key: string) {
    set((old) => {
      const target = old.find((i) => i.key === key);
      return target ? [target, ...old.filter((i) => i !== target)] : old;
    });
  }
  return {
    current,
    head,
    paused,
    pause,
    edit,
    change,
    enqueue,
    remove,
    first,
    sending,
    save: () => {
      if (edit?.text.trim())
        set((old) =>
          old.map((i) =>
            i.key === edit.key ? { ...i, text: edit.text.trim() } : i,
          ),
        );
      change(undefined);
    },
  };
}

export function MessageQueue({
  model: q,
}: {
  model: ReturnType<typeof useMessageQueue>;
}) {
  if (!q.head) return null;
  return (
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
                onChange={(e) => q.change({ ...item, text: e.target.value })}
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
                  aria-label={"Move queued message " + (i + 1) + " to front"}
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
                onClick={() => q.remove(item.key)}
              >
                <X size={15} />
              </button>
            </div>
          ),
        )}
      </div>
    </section>
  );
}
