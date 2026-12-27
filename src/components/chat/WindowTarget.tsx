import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { BUTTON } from "../../lib/constants/styles";

type Reader = "Preview" | "TextEdit";
type Target = {
  app: Reader;
  token: string;
  title: string;
  position: number | null;
};
function forget(target: Target) {
  void invoke("forget_window", { token: target.token }).catch(() => {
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
  useEffect(() => {
    if (!target) return;
    const timer = window.setTimeout(() => {
      select(undefined);
      report("Window selection expired. Inspect again.");
    }, 45000);
    return () => {
      clearTimeout(timer);
      forget(target);
    };
  }, [target]);
  async function run(
    app: Reader,
    request?: Target,
    action: "Raise" | "ScrollUp" | "ScrollDown" = "Raise",
  ) {
    if (busy) return;
    const n = ++current.current;
    wait(true);
    report("");
    try {
      if (request) {
        const status = await invoke<string>("act_on_window", {
          token: request.token,
          action,
        });
        if (current.current === n) report(status);
        return;
      }
      const result = await invoke<Target>("inspect_window", { app });
      if (current.current === n) select(result);
      else forget(result);
    } catch (error) {
      if (current.current === n) report(String(error));
    } finally {
      if (current.current === n) {
        if (request) select(undefined);
        wait(false);
      }
    }
  }
  const button = BUTTON + " min-h-control text-ember";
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
            Review the title and action in the system dialog before approving.
            {target.position != null
              ? " Scroll position " +
                Math.round(target.position * 100) +
                "%. Scroll once by up to 20% of the range."
              : " No single adjustable scrollbar found."}
          </p>
          <div className="flex flex-wrap gap-x-3">
            <button
              type="button"
              className={button}
              disabled={busy}
              onClick={() => run(target.app, target)}
            >
              Raise window…
            </button>
            {target.position != null && (
              <>
                <button
                  type="button"
                  className={button}
                  disabled={busy || target.position < 0.001}
                  onClick={() => run(target.app, target, "ScrollUp")}
                >
                  Scroll up…
                </button>
                <button
                  type="button"
                  className={button}
                  disabled={busy || target.position > 0.999}
                  onClick={() => run(target.app, target, "ScrollDown")}
                >
                  Scroll down…
                </button>
              </>
            )}
            <button
              type="button"
              className={button}
              onClick={() => select(undefined)}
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
            {(["Preview", "TextEdit"] as const).map((app) => (
              <button
                type="button"
                className={button}
                key={app}
                disabled={busy}
                onClick={() => run(app)}
              >
                Inspect {app}
              </button>
            ))}
          </div>
        </>
      )}
      {(notice || busy) && (
        <p role="status">{busy ? "Checking the window…" : notice}</p>
      )}
    </section>
  );
}
