import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { BUTTON, ACTION } from "../../lib/constants/styles";

export default function ScreenExport({ text }: { text: string }) {
  const [show, preview] = useState(false);
  const save = useMutation({
    gcTime: 0,
    mutationFn: (open: boolean) =>
      invoke<boolean>("save_screen_text", { text, open }),
    onSuccess: () => preview(false),
  });
  const button = BUTTON + " min-h-control text-ember";
  if (!show)
    return (
      <div className="flex items-center flex-wrap gap-x-3">
        <button
          type="button"
          className={button}
          onClick={() => {
            save.reset();
            preview(true);
          }}
        >
          Export selected lines
        </button>
        {save.data !== undefined && (
          <span role="status">
            {save.data ? "New text file saved." : "Save cancelled."}
          </span>
        )}
      </div>
    );
  return (
    <section aria-label="Export preview">
      <p className="text-muted">
        Save only these lines in a new, unencrypted text file.
      </p>
      <pre className="max-h-32 overflow-auto whitespace-pre-wrap wrap-anywhere select-text">
        {text}
      </pre>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={ACTION}
          disabled={save.isPending}
          onClick={() => save.mutate(false)}
        >
          Save new TXT
        </button>
        {navigator.userAgent.includes("Mac") && (
          <button
            type="button"
            className={button}
            disabled={save.isPending}
            onClick={() => save.mutate(true)}
          >
            Save and open in TextEdit
          </button>
        )}
        <button
          type="button"
          className={button}
          disabled={save.isPending}
          onClick={() => preview(false)}
        >
          Cancel export
        </button>
      </div>
      {save.error && <p role="alert">{String(save.error)}</p>}
    </section>
  );
}
