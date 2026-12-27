import { ArrowUp, X } from "lucide-react";
import { ICON } from "../../lib/constants/styles";
import type { Attachment } from "../../lib/types/chat";
import { documentSet } from "../../lib/utils/files";

export default function DocumentSelection({
  documents,
  attach,
  busy,
}: {
  documents: NonNullable<Attachment["documents"]>;
  attach: (f: Attachment | null) => void;
  busy: boolean;
}) {
  return (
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
  );
}
