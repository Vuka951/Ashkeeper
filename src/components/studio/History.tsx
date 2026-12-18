import { useState } from "react";
import { Trash2 } from "lucide-react";
import { ROW, ICON, BUTTON } from "../../lib/constants/styles";
import type { StudioState } from "../../lib/queries/useStudio";

export default function History({
  studio: s,
  close,
}: {
  studio: StudioState;
  close: () => void;
}) {
  const [pending, setPending] = useState<number>();
  const { history, restore, remove } = s;
  const error = history.error || restore.error || remove.error;
  return (
    <>
      <p className="mb-3 text-caption text-muted">
        The last 20 takes stay on this device. Choose one to load its audio and
        settings.
      </p>
      {error && (
        <p role="alert" className="text-danger">
          {String(error)}
        </p>
      )}
      {history.data?.length === 0 && <p>Your first take will appear here.</p>}
      <div className="max-h-80 overflow-y-auto">
        {history.data?.map((t) => (
          <div
            key={t.id}
            className="flex items-center border-t border-line py-1"
          >
            <button
              className={ROW + " flex-1 min-w-0 text-left py-2"}
              disabled={s.busy}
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
            {pending === t.id ? (
              <div className="flex gap-2">
                <button
                  className={BUTTON + " text-danger min-h-control"}
                  disabled={s.busy}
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
                disabled={s.busy}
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
