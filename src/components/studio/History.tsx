import { mediaDrag, MediaTargets } from "../chat/MediaDrag";
import {
  HistorySearch,
  Organise,
  useHistorySearch,
} from "../shared/HistorySearch";
import { Favourite, HistoryControls } from "../shared/HistoryControls";
import { useState } from "react";
import { MessageSquarePlus, Trash2 } from "lucide-react";
import { ROW, ICON, BUTTON } from "../../lib/constants/styles";
import type { StudioState, RecordTake } from "../../lib/queries/useStudio";

export default function History({
  studio: s,
  send,
  listening,
  close,
}: {
  send: (t: RecordTake) => void;
  listening: boolean;
  studio: StudioState;
  close: () => void;
}) {
  const [pending, setPending] = useState<number>();
  const { history, restore, remove } = s;
  const [only, setOnly] = useState(false);
  const search = useHistorySearch(history.data, s.settings, only, (t) => ({
    text: t.prompt + " " + t.seconds + "s",
    model:
      t.kind === "music"
        ? "Stable Audio 3 · Small-Music"
        : "Stable Audio 3 · Small-SFX",
    seed: t.seed,
    duration:
      t.seconds <= 5
        ? "1–5 seconds"
        : t.seconds <= 30
          ? "6–30 seconds"
          : "Over 30 seconds",
  }));
  const { items } = search;
  const error = history.error || restore.error || remove.error;
  return (
    <>
      {!s.busy && !listening && (
        <MediaTargets
          position="top-16"
          choices={(asset) =>
            "request" in asset || !history.data?.includes(asset)
              ? []
              : [
                  { label: "Add to chat", apply: () => send(asset) },
                  {
                    label: "Open in player",
                    apply: () => restore.mutate(asset, { onSuccess: close }),
                  },
                ]
          }
        />
      )}
      <HistoryControls
        settings={s.settings}
        only={only}
        setOnly={setOnly}
        empty={search.total === 0}
        disabled={s.busy || listening}
      />
      <HistorySearch search={search} />
      {error && (
        <p role="alert" className="text-danger">
          {String(error)}
        </p>
      )}
      {!only && history.data?.length === 0 && (
        <p>Your first take will appear here.</p>
      )}
      <div className="max-h-80 overflow-y-auto">
        {items?.map((t) => (
          <div
            key={t.id}
            className="flex items-center border-t border-line py-1"
          >
            <button
              {...(!s.busy &&
                !listening &&
                mediaDrag(t, "Drag to chat or the player"))}
              className={ROW + " flex-1 min-w-0 text-left py-2"}
              disabled={s.busy || listening}
              onClick={() => restore.mutate(t, { onSuccess: close })}
            >
              <span className="min-w-0">
                <span className="block truncate">{t.prompt}</span>
                <span className="text-caption text-muted">
                  {t.kind === "music" ? "Music" : "SFX"} · {t.seconds} s ·{" "}
                  {new Date(t.created).toLocaleString()}
                </span>
              </span>
            </button>
            <button
              className={ICON + " text-ember"}
              title="Send to chat"
              aria-label={"Send to chat: " + t.prompt}
              disabled={s.busy || listening}
              onClick={() => send(t)}
            >
              <MessageSquarePlus size={17} />
            </button>
            <Organise
              id={t.id}
              settings={s.settings}
              names={search.collections}
            />
            <Favourite
              settings={s.settings}
              id={t.id}
              disabled={s.busy || listening}
            />
            {pending === t.id ? (
              <div className="flex gap-2">
                <button
                  className={BUTTON + " text-danger min-h-control"}
                  disabled={s.busy || listening}
                  onClick={() => remove.mutate(t.id)}
                >
                  Delete take
                </button>
                <button
                  className={BUTTON + " text-muted min-h-control"}
                  onClick={() => setPending(undefined)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                className={ICON}
                disabled={s.busy || listening}
                aria-label={"Delete " + t.prompt}
                onClick={() => setPending(t.id)}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
