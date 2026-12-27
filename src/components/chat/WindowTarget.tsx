import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { BUTTON } from "../../lib/constants/styles";

type Reader = "Preview" | "TextEdit";
type Target = {
  app: Reader;
  token: string;
  title: string;
  position: number | null;
  restoring?: boolean;
};
type Action = "Raise" | "ScrollUp" | "ScrollDown" | "Restore";
type Receipt = { message: string; undo: string | null };
function forget(token: string) {
  void invoke("forget_window", { token }).catch(() => {
    /* The native lease expires independently. */
  });
}

export default function WindowTarget() {
  const [target, select] = useState<Target>();
  const [notice, report] = useState("");
  const current = useRef(0);
  const [busy, wait] = useState(false);
  useEffect(
    () => () => {
      current.current++;
    },
    [],
  );
  function discard(message: string) {
    current.current++;
    select(undefined);
    report(message);
    wait(false);
  }
  useEffect(() => {
    if (!target) return;
    const timer = window.setTimeout(
      () => discard("Window selection expired. Inspect again."),
      45000,
    );
    return () => {
      clearTimeout(timer);
      forget(target.token);
    };
  }, [target]);

  async function run(choice: Reader | Action) {
    if (busy) return;
    const n = ++current.current;
    wait(true);
    report("");
    try {
      if (choice === "Preview" || choice === "TextEdit") {
        const result = await invoke<Target>("inspect_window", { app: choice });
        if (current.current === n) select(result);
        else forget(result.token);
      } else if (target) {
        const { message, undo } = await invoke<Receipt>("act_on_window", {
          token: target.token,
          action: choice,
        });
        if (current.current !== n) {
          if (undo) forget(undo);
          return;
        }
        report(message);
        select(undo ? { ...target, token: undo, restoring: true } : undefined);
      }
    } catch (error) {
      if (current.current === n) discard(String(error));
    } finally {
      if (current.current === n) wait(false);
    }
  }

  const button = BUTTON + " min-h-control text-ember";
  function choice(name: Reader | Action, label: string, disabled = false) {
    return (
      <button
        type="button"
        className={button}
        disabled={busy || disabled}
        onClick={() => run(name)}
      >
        {label}
      </button>
    );
  }
  return (
    <section aria-label="Choose a window" className="space-y-1">
      {target ? (
        <>
          <p className="wrap-anywhere">
            {target.app} · <bdi>{target.title}</bdi>
          </p>
          <p className="text-muted">
            Selected for up to 45 seconds. The window title stays out of chat.
          </p>
          <p>
            Review the title and action in the system dialog before approving.{" "}
            {target.position != null
              ? target.restoring
                ? "Restore the earlier position of " +
                  Math.round(target.position * 100) +
                  "% if the scrollbar is unchanged."
                : "Scroll position " +
                  Math.round(target.position * 100) +
                  "%. Scroll once by up to 20% of the range."
              : "No single adjustable scrollbar found."}
          </p>
          <div className="flex flex-wrap gap-x-3">
            {target.restoring ? (
              choice("Restore", "Restore position…")
            ) : (
              <>
                {choice("Raise", "Raise window…")}
                {target.position != null && (
                  <>
                    {choice("ScrollUp", "Scroll up…", target.position < 0.001)}
                    {choice(
                      "ScrollDown",
                      "Scroll down…",
                      target.position > 0.999,
                    )}
                  </>
                )}
              </>
            )}
            <button
              type="button"
              className={button}
              onClick={() => discard("")}
            >
              Forget window
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Inspect a running app’s focused window. Check its title and
            scrollbar. Choose the app yourself, independently of any screenshot
            or suggestion.
          </p>
          <div className="flex flex-wrap gap-x-3">
            {choice("Preview", "Inspect Preview")}
            {choice("TextEdit", "Inspect TextEdit")}
          </div>
        </>
      )}
      {(notice || busy) && (
        <p role="status">{busy ? "Checking the window…" : notice}</p>
      )}
    </section>
  );
}
