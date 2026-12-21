import Versions from "../shared/Versions";
import { modelOptions } from "../../lib/queries/desktop";
import { infer } from "../../lib/queries/intelligence";
import { useMutation } from "@tanstack/react-query";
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
  part,
  close,
}: {
  book: number;
  citation?: Passage;
  part?: number;
  close: () => void;
}) {
  const result = useQuery({
    queryKey: ["read-book", book],
    queryFn: () => invoke<Passage[]>("read_passages", { book }),
    gcTime: 0,
  });
  const [at, select] = useState(citation?.part ?? part ?? 1);
  const focus = useRef<HTMLDivElement>(null);
  useEffect(() => {
    focus.current?.scrollIntoView({ block: "center" });
  }, [at, result.data]);
  const rows = result.data ?? [];
  const current = rows.find((h) => h.part === at);
  const models = useQuery(modelOptions);
  const study = useMutation({
    mutationFn: (task: string) => {
      const model =
        models.data?.find((m) => m.id === localStorage.getItem("model")) ??
        models.data?.[0];
      if (!model) throw Error("Install a chat model first.");
      const sample =
        rows.length <= 12
          ? rows
          : Array.from(
              { length: 12 },
              (_, i) => rows[Math.round((i * (rows.length - 1)) / 11)],
            );
      return infer(
        model.id,
        task + ". Cite the passage numbers you used.",
        sample
          .map((r) => "[" + r.part + "] " + r.text.slice(0, 600))
          .join("\n"),
      );
    },
  });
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
          <Versions kind="book" id={book} current={rows.map((r) => r.text)} />
          <details className="text-sm mb-3">
            <summary className="cursor-pointer text-ember">
              Study with a local model
            </summary>
            <p>Uses up to 12 sampled passages.</p>
            {[
              "Summarise this document",
              "Create flashcards",
              "Write a quiz with answers",
              "Suggest a category and tags",
            ].map((t) => (
              <button
                disabled={study.isPending}
                key={t}
                className={BUTTON + " mr-3"}
                onClick={() => study.mutate(t)}
              >
                {t}
              </button>
            ))}
            <div className="whitespace-pre-wrap max-h-52 overflow-auto">
              {study.isPending
                ? "Working…"
                : study.error
                  ? String(study.error)
                  : study.data}
            </div>
          </details>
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
