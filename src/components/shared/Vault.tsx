import {
  protectDrafts,
  releaseDrafts,
  flushDrafts,
} from "../../lib/queries/privateDrafts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
type Status = {
  protected: boolean;
  locked: boolean;
  warning?: string;
  free?: number;
};
export function Vault({ children }: { children: ReactNode }) {
  const { data, error, refetch } = useQuery({
    queryKey: ["vault"],
    queryFn: async () => {
      const info = await invoke<Status>("vault_status");
      if (info.protected && !info.locked) await protectDrafts();
      return info;
    },
  });
  const [locked, lock] = useState(false),
    [hidden, hide] = useState(false),
    [issue, fail] = useState(""),
    [wait, busy] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const [draftError, problem] = useState("");
  useEffect(() => {
    const onError = (e: Event) => problem((e as CustomEvent).detail);
    window.addEventListener("draft-error", onError);
    return () => window.removeEventListener("draft-error", onError);
  }, []);
  const blocked = locked || data?.locked;
  useEffect(() => {
    if (blocked) {
      window.dispatchEvent(new Event("voice-lock"));
      if (locked) void invoke("lock_screen");
      modal.current?.showModal();
      return;
    }
    modal.current?.close();
    if (!data?.protected) return;
    let timer: number;
    function touch() {
      clearTimeout(timer);
      const minutes = Number(localStorage.getItem("autoLock"));
      if (minutes > 0)
        timer = window.setTimeout(() => lock(true), minutes * 60000);
    }
    const events = [
      "keydown",
      "pointerdown",
      "pointermove",
      "wheel",
      "lock-time",
    ];
    function now() {
      lock(true);
    }
    window.addEventListener("lock-now", now);
    events.forEach((e) => window.addEventListener(e, touch));
    touch();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, touch));
      window.removeEventListener("lock-now", now);
    };
  }, [data, blocked, locked]);
  if (error)
    return (
      <p role="alert">
        {String(error)}{" "}
        <button className={BUTTON} onClick={() => void refetch()}>
          Retry
        </button>
      </p>
    );
  if (!data) return null;
  const message =
    data.warning ||
    (data.free != null && data.free < 1e9
      ? "Less than 1 GB of storage available. Check Data and storage."
      : "");
  return (
    <>
      {!data.locked && children}
      {draftError && (
        <button
          className={BUTTON + " fixed bottom-2 right-2 bg-raised z-50"}
          onClick={() =>
            void flushDrafts().then(
              () => problem(""),
              (e) => problem(String(e)),
            )
          }
        >
          Retry encrypted draft save · {draftError}
        </button>
      )}
      {message && !hidden && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-4 z-50 rounded-lg bg-raised p-3"
        >
          {message}{" "}
          <button className={BUTTON} onClick={() => hide(true)}>
            Dismiss
          </button>
        </div>
      )}
      <dialog
        className="m-auto bg-sidebar p-6 text-ink backdrop:bg-sidebar"
        ref={modal}
        onCancel={(e) => e.preventDefault()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <form
          className="grid gap-3 text-sm"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = e.currentTarget;
            busy(true);
            fail("");
            try {
              await invoke("unlock", { pass: new FormData(f).get("pass") });
              f.reset();
              await refetch();
              lock(false);
            } catch (e) {
              fail(String(e));
            } finally {
              busy(false);
            }
          }}
        >
          <h1 className="font-display text-xl">Unlock Ashkeeper</h1>
          <label>
            Password
            <input
              required
              autoFocus
              type="password"
              name="pass"
              className={LABELED_FIELD}
            />
          </label>
          {issue && <p role="alert">{issue}</p>}
          <button disabled={wait} className={ACTION}>
            {wait ? "Opening…" : "Unlock"}
          </button>
        </form>
      </dialog>
    </>
  );
}
export function Protection({
  enabled,
  run,
}: {
  enabled: boolean;
  run: (task: () => Promise<void>) => void;
}) {
  return (
    <details>
      <summary className="cursor-pointer text-ember">
        Password and encryption · {enabled ? "On" : "Off"}
      </summary>
      <p className="my-2 text-muted">
        Protect the database, future automatic backups and restore safety copies
        with one password. Drafts and failed-save recovery move to this
        database. Existing backups, preferences and model files are separate.
        Make a backup first. Lost passwords cannot be recovered.
      </p>
      {enabled && (
        <>
          <label>
            Lock after inactivity
            <select
              className={LABELED_FIELD}
              defaultValue={localStorage.getItem("autoLock") ?? "0"}
              onChange={(e) => {
                localStorage.setItem("autoLock", e.target.value);
                window.dispatchEvent(new Event("lock-time"));
              }}
            >
              {[0, 1, 5, 15, 30].map((m) => (
                <option key={m} value={m}>
                  {m ? m + " min" : "Off"}
                </option>
              ))}
            </select>
          </label>
          <button
            className={BUTTON + " text-ember"}
            onClick={() => window.dispatchEvent(new Event("lock-now"))}
          >
            Lock now
          </button>
        </>
      )}
      <form
        className="mt-3 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run(async () => {
            const next = enabled ? "" : String(f.get("next"));
            if (!enabled && next !== f.get("repeat"))
              throw Error("Passwords do not match.");
            await invoke("protect", { current: f.get("current") ?? "", next });
            if (enabled) await releaseDrafts();
            else await protectDrafts();
            localStorage.removeItem("autoLock");
            location.reload();
          });
        }}
      >
        {enabled ? (
          <label>
            Current password
            <input
              name="current"
              required
              type="password"
              className={LABELED_FIELD}
            />
          </label>
        ) : (
          <>
            <label>
              New password
              <input
                name="next"
                type="password"
                required
                minLength={10}
                className={LABELED_FIELD}
              />
            </label>
            <label>
              Repeat password
              <input
                name="repeat"
                type="password"
                required
                className={LABELED_FIELD}
              />
            </label>
          </>
        )}
        <button className={ACTION}>
          {enabled
            ? "Decrypt database and remove lock"
            : "Encrypt database and reload"}
        </button>
      </form>
    </details>
  );
}
