import Original from "./Original";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { location, type Passage } from "../../lib/queries/library";
import { BUTTON } from "../../lib/constants/styles";
import Sheet from "../shared/Sheet";

export default function Reader({
  book,
  citation,
  close,
}: {
  book: number;
  citation?: Passage;
  close: () => void;
}) {
  const result = useQuery({
    queryKey: ["read-book", book],
    queryFn: () => invoke<Passage[]>("read_passages", { book }),
    gcTime: 0,
  });
  const [at, select] = useState(citation?.part ?? 1);
  const focus = useRef<HTMLDivElement>(null);
  useEffect(() => {
    focus.current?.scrollIntoView({ block: "center" });
  }, [at, result.data]);
  const rows = result.data ?? [];
  const current = rows.find((h) => h.part === at);
  const same =
    !citation ||
    rows.some((h) => h.part === citation.part && h.text === citation.text);
  return (
    <Sheet
      wide
      title={rows[0]?.name ?? "Document"}
      description="Indexed text from the current Library copy. Adjacent passages may overlap."
      close={close}
    >
      {current?.page && /\.pdf$/i.test(current.name) && (
        <Original book={book} hit={current} />
      )}
      {result.error && <p role="alert">{String(result.error)}</p>}
      {result.isPending ? (
        <p>Opening document…</p>
      ) : (
        <>
          {!same && (
            <p className="mb-3 text-ember">
              This document changed or was removed. The saved citation is still
              in the conversation.
            </p>
          )}
          {rows.length > 0 && (
            <>
              <div className="mb-3 flex items-center justify-between text-sm">
                <button
                  className={BUTTON}
                  disabled={at <= 1}
                  onClick={() => select(at - 1)}
                >
                  Previous passage
                </button>
                <span>
                  {at} / {rows.length}
                </span>
                <button
                  className={BUTTON}
                  disabled={at >= rows.length}
                  onClick={() => select(at + 1)}
                >
                  Next passage
                </button>
              </div>
              <div className="max-h-[50dvh] space-y-3 overflow-auto text-sm">
                {rows.map((h) => (
                  <div
                    ref={at === h.part ? focus : undefined}
                    key={h.part}
                    className={
                      "rounded-lg p-3 whitespace-pre-wrap wrap-anywhere " +
                      (at === h.part ? "bg-hover text-ember" : "text-ink")
                    }
                  >
                    <p className="mb-1 text-caption text-muted">
                      {location(h)} · #{h.part}
                    </p>
                    {h.text}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
