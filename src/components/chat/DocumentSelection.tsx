import { useMutation } from "@tanstack/react-query";
import { exportFile } from "../../lib/utils/export";
import { ArrowUp, X } from "lucide-react";
import { BUTTON, ICON } from "../../lib/constants/styles";
import type { Attachment } from "../../lib/types/chat";
import { documentSet } from "../../lib/utils/files";

export default function DocumentSelection({
  documents,
  question,
  attach,
  busy,
}: {
  question: string;
  documents: NonNullable<Attachment["documents"]>;
  attach: (f: Attachment | null) => void;
  busy: boolean;
}) {
  const save = useMutation({
    mutationFn: async () => {
      const { documentPack } = await import("../../lib/utils/documentPack");
      return exportFile("zip", documentPack(documentSet(documents)!, question));
    },
  });
  return (
    <>
      <ol className="mb-2">
        {documents.map((doc, i) => (
          <li key={i} className="flex items-center gap-1">
            <span className="min-w-0 flex-1 truncate">
              {i + 1} · {doc.name}
            </span>
            {i > 0 && (
              <button
                type="button"
                className={ICON}
                disabled={busy}
                title="Move up"
                aria-label={"Move " + doc.name + " up"}
                onClick={() => {
                  const next = documents.slice();
                  [next[i - 1], next[i]] = [next[i], next[i - 1]];
                  attach(documentSet(next));
                }}
              >
                <ArrowUp size={15} />
              </button>
            )}
            <button
              type="button"
              className={ICON}
              disabled={busy}
              title="Remove from request"
              aria-label={"Remove " + doc.name + " from request"}
              onClick={() =>
                attach(documentSet(documents.filter((_, index) => index !== i)))
              }
            >
              <X size={15} />
            </button>
          </li>
        ))}
      </ol>
      <button
        className={BUTTON + " text-ember min-h-control"}
        type="button"
        disabled={busy || save.isPending}
        onClick={() => save.mutate()}
        title="Includes the source filenames and the preview text"
      >
        Save excerpts and filenames as ZIP
      </button>
      {save.error && <p role="alert">{String(save.error)}</p>}
      {save.data && <p role="status">Saved excerpt archive.</p>}
    </>
  );
}
