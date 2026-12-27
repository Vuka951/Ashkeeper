import WindowTarget from "./WindowTarget";
import { useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import { BUTTON } from "../../lib/constants/styles";

export default function WindowReview() {
  const [active, toggle] = useState(false);
  const access = useMutation({
    gcTime: 0,
    mutationFn: (prompt: boolean) =>
      invoke<boolean | null>("window_access", { prompt }),
  });
  const button = BUTTON + " min-h-control text-ember";
  return (
    <section aria-label="Mac window access" className="text-sm space-y-1">
      <button
        type="button"
        className={button}
        aria-expanded={active}
        onClick={() => {
          if (!active) access.mutate(false);
          else access.reset();
          toggle(!active);
        }}
      >
        {active ? "Close window tools" : "Window tools"}
      </button>
      {active && (
        <>
          {access.isPending && <p role="status">Checking support…</p>}
          {access.error && <p role="alert">{String(access.error)}</p>}
          {access.data === null && (
            <p className="text-muted">
              Window controls require macOS. Select recognized lines to save or
              copy them instead.
            </p>
          )}
          {access.data === false && (
            <>
              <p>
                Mac window controls are optional. Accessibility gives broad
                system access. Ashkeeper uses it only for selected Preview and
                TextEdit windows.
              </p>
              <p className="text-muted">
                You can grant or revoke access in System Settings → Privacy
                &amp; Security → Accessibility. Reading a screenshot does not
                need it.
              </p>
              <div className="flex flex-wrap gap-x-3">
                <button
                  type="button"
                  className={button}
                  onClick={() => access.mutate(true)}
                >
                  Request Accessibility access
                </button>
                <button
                  type="button"
                  className={button}
                  onClick={() => access.mutate(false)}
                >
                  Recheck permission
                </button>
              </div>
            </>
          )}
          {access.data === true && <WindowTarget />}
          {access.data === true && (
            <p className="text-muted">
              Accessibility granted. Revoke in System Settings → Privacy &amp;
              Security → Accessibility.
            </p>
          )}
        </>
      )}
    </section>
  );
}
