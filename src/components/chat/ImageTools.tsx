import { reviewedText } from "../../lib/utils/reviewedText";
import ScreenReview from "./ScreenReview";
import { enqueue } from "../../lib/queries/downloads";
import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ScanText, Download, X } from "lucide-react";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { size } from "../../lib/utils/models";
import type { Attachment } from "../../lib/types/chat";
import { ocr, pixels } from "../../lib/utils/files";

export function useVision(id: string | undefined, enabled: boolean) {
  const client = useQueryClient();
  const [progress, setProgress] = useState(0);
  const status = useQuery({
    queryKey: ["vision", id],
    enabled: enabled && !!id,
    queryFn: () =>
      invoke<{ installed: boolean; bytes: number } | null>("vision_status", {
        id,
      }),
  });
  const install = useMutation({
    mutationFn: async (model: string) => {
      setProgress(0);
      await enqueue(
        "install_vision",
        { id: model },
        "Vision adapter",
        status.data?.bytes ?? 0,
        setProgress,
      );
      await client.invalidateQueries({ queryKey: ["vision", model] });
    },
  });
  return { id, status, install, progress };
}

export default function ImageTools({
  chatId,
  file,
  vision: v,
  attach,
  busy,
}: {
  chatId: string;
  file: Attachment;
  vision: ReturnType<typeof useVision>;
  attach: (f: Attachment | null) => void;
  busy: boolean;
}) {
  const editor = useRef<HTMLTextAreaElement>(null);
  const [selected, select] = useState(false);
  const [notice, report] = useState("");
  async function excerpt(copy: boolean) {
    const field = editor.current;
    if (!field || busy) return;
    if (selected && field.selectionStart === field.selectionEnd) {
      report("Select the text again.");
      return;
    }
    try {
      const value = reviewedText(
        field.value,
        field.selectionStart,
        field.selectionEnd,
      );
      if (copy) {
        await navigator.clipboard.writeText(value.text);
        report("Copied to clipboard.");
      } else {
        attach(value);
        select(false);
        report("Only the reviewed text remains attached.");
      }
    } catch {
      report(
        copy
          ? "Copy failed. Select text and use the system copy shortcut."
          : "Select readable text first.",
      );
    }
  }
  const review = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      const img = new Image();
      img.src =
        "data:image/png;base64," + (await pixels(file.images![0], chatId));
      await img.decode();
      if (img.naturalWidth > 2048 || img.naturalHeight > 2048)
        throw Error("Choose an image up to 2048 pixels.");
      const frame = document.createElement("canvas");
      frame.width = img.naturalWidth;
      frame.height = img.naturalHeight;
      frame.getContext("2d")!.drawImage(img, 0, 0);
      return frame;
    },
  });
  const extract = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      const lines = [];
      for (const [i, p] of file.images!.entries()) {
        const result = await ocr(await pixels(p, chatId));
        if (result.trim())
          lines.push(
            (file.images!.length > 1 ? "[Image " + (i + 1) + "]\n" : "") +
              result,
          );
      }
      const text = lines.join("\n\n");
      if (!text.trim()) throw Error("No text found. Try a clearer crop.");
      return text;
    },
  });
  const { id, status, install, progress } = v;
  const adapter = status.data;
  const error =
    review.error ||
    extract.error ||
    (!file.asText && (status.error || install.error));
  return (
    <div className="w-full space-y-2 px-2 text-sm">
      {file.images && (
        <div className="space-y-1">
          <div className="flex flex-wrap gap-2">
            {file.images.map((p, i) => (
              <button
                key={p.id}
                type="button"
                disabled={busy || extract.isPending || review.isPending}
                className={
                  BUTTON + " bg-hover px-2 py-1 text-muted hover:text-ink"
                }
                title={"Remove " + p.name + " from the next question"}
                aria-label={"Remove image " + (i + 1)}
                onClick={() => {
                  const images = file.images!.filter(
                    (other) => other.id !== p.id,
                  );
                  attach(
                    images.length
                      ? { ...file, images, text: "", asText: false }
                      : null,
                  );
                }}
              >
                {i + 1}
                <img
                  className="size-11 rounded object-contain bg-canvas"
                  alt={p.name}
                  src={p.thumb}
                />
                <X size={14} />
              </button>
            ))}
            {file.images.length > 1 && (
              <button
                type="button"
                className={BUTTON + " min-h-control text-muted hover:text-ink"}
                disabled={busy}
                onClick={() => attach(null)}
              >
                Clear all
              </button>
            )}
          </div>
          {!file.asText && file.images.some((p) => p.canvas) && (
            <details className="text-muted">
              <summary className="cursor-pointer text-ember">
                Canvas prompts and settings
              </summary>
              <div className="max-h-36 overflow-auto space-y-3 py-2">
                {file.images.map(
                  ({ canvas: c, id }, i) =>
                    c && (
                      <div key={id}>
                        <p>
                          Image {i + 1} · {c.settings}
                        </p>
                        <p className="text-ink whitespace-pre-wrap wrap-anywhere">
                          {c.description}
                        </p>
                        {c.prompt !== c.description.trim() && (
                          <p className="mt-1 whitespace-pre-wrap wrap-anywhere">
                            {c.prompt}
                          </p>
                        )}
                      </div>
                    ),
                )}
              </div>
            </details>
          )}
          <div className="flex flex-wrap items-center gap-x-3">
            {file.asText ? (
              <button
                type="button"
                className={BUTTON + " text-ember min-h-control"}
                disabled={busy}
                onClick={() => {
                  select(false);
                  report("");
                  attach({ ...file, asText: false });
                }}
              >
                {file.images.length > 1
                  ? "Use images instead"
                  : "Use image instead"}
              </button>
            ) : (
              <>
                {adapter?.installed ? (
                  <p className="text-muted">
                    {file.images.some((p) => p.png)
                      ? file.images.length > 1
                        ? "Compare images in order"
                        : "Ask about this image"
                      : file.images.length === 1
                        ? "Using saved image"
                        : "Using saved images"}
                  </p>
                ) : adapter && id ? (
                  <button
                    type="button"
                    className={BUTTON + " text-ember min-h-control"}
                    disabled={busy || install.isPending}
                    onClick={() => install.mutate(id)}
                  >
                    <Download size={15} />
                    {install.isPending
                      ? "Downloading " + size(progress)
                      : "Download vision · " + size(adapter.bytes)}
                  </button>
                ) : (
                  <p className="text-muted">
                    {status.isFetching
                      ? "Checking vision…"
                      : "Choose a vision model or extract the text."}
                  </p>
                )}
                {file.images.length === 1 && (
                  <button
                    type="button"
                    className={BUTTON + " text-ember min-h-control"}
                    disabled={busy || extract.isPending || review.isPending}
                    onClick={() => review.mutate()}
                  >
                    Crop or redact
                  </button>
                )}
                {review.data && !busy && (
                  <ScreenReview
                    model={id}
                    frame={review.data}
                    attachText={(text) => {
                      review.reset();
                      attach(reviewedText(text, 0, 0));
                    }}
                    close={() => review.reset()}
                    attach={(picture) => {
                      review.reset();
                      attach({
                        name: picture.name,
                        text: "",
                        images: [picture],
                      });
                    }}
                  />
                )}
                <button
                  type="button"
                  className={BUTTON + " text-ember min-h-control"}
                  disabled={busy || extract.isPending || review.isPending}
                  onClick={() =>
                    file.text
                      ? attach({ ...file, asText: true })
                      : extract.mutate(undefined, {
                          onSuccess: (text) =>
                            attach({ ...file, text, asText: true }),
                        })
                  }
                >
                  <ScanText size={16} />
                  {extract.isPending ? "Reading…" : "Extract text"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {file.asText && (
        <>
          <label className="block text-muted">
            Extracted text · Check before sending
            <textarea
              ref={editor}
              className={LABELED_FIELD + " resize-y text-ink"}
              onSelect={(e) =>
                select(
                  e.currentTarget.selectionStart !==
                    e.currentTarget.selectionEnd,
                )
              }
              value={file.text}
              disabled={busy}
              onChange={(e) => {
                report("");
                attach({ ...file, text: e.target.value });
              }}
            />
          </label>
          <div className="flex flex-wrap gap-x-3 items-center">
            <button
              type="button"
              disabled={busy || !file.text.trim()}
              className={BUTTON + " text-ember min-h-control"}
              onClick={() => void excerpt(true)}
            >
              {selected ? "Copy selection" : "Copy reviewed text"}
            </button>
            {(selected || file.images?.length) && (
              <button
                type="button"
                disabled={busy || !file.text.trim()}
                className={BUTTON + " text-ember min-h-control"}
                title="Detach the source and keep just the reviewed text in this draft"
                onClick={() => void excerpt(false)}
              >
                {selected ? "Keep selection only" : "Detach images"}
              </button>
            )}
            {notice && (
              <span role="status" className="text-muted">
                {notice}
              </span>
            )}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {String(error)}
        </p>
      )}
    </div>
  );
}
