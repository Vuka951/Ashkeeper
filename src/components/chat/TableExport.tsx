import { invoke } from "@tauri-apps/api/core";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { BUTTON, ACTION } from "../../lib/constants/styles";

export default function TableExport({
  text,
  attach,
}: {
  text?: string;
  attach: (text: string) => void;
}) {
  const [active, toggle] = useState(false);
  const save = useMutation({
    gcTime: 0,
    mutationFn: async () =>
      invoke<boolean>("save_screen_text", { text, open: false, table: true }),
  });
  const button = BUTTON + " min-h-control text-ember";
  if (!text)
    return (
      <p role="alert">
        Use non-empty cells without quotes, tabs or control characters. Keep the
        table under 8,000 characters.
      </p>
    );
  return (
    <>
      <button
        className={button}
        aria-expanded={active}
        type="button"
        onClick={() => toggle(!active)}
      >
        {active ? "Hide TSV preview" : "Preview corrected TSV"}
      </button>
      {active && (
        <section aria-label="TSV preview">
          <p className="text-muted">
            Review before sharing. A leading apostrophe protects punctuation
            such as = and +. Import as tab-separated text. Files are
            unencrypted.
          </p>
          <pre tabIndex={0} className="max-h-40 overflow-auto select-text">
            {text}
          </pre>
          <div className="flex flex-wrap gap-3">
            <button
              className={ACTION}
              type="button"
              disabled={save.isPending}
              onClick={() => save.mutate()}
            >
              Save new TSV
            </button>
            <button
              className={button}
              type="button"
              disabled={save.isPending}
              onClick={() => attach(text)}
            >
              Attach table as text
            </button>
            {save.data !== undefined && (
              <span role="status">
                {save.data ? "New table saved." : "Save cancelled."}
              </span>
            )}
            {save.error && <span role="alert">{String(save.error)}</span>}
          </div>
        </section>
      )}
    </>
  );
}
