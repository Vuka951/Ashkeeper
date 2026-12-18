import { Channel, invoke } from "@tauri-apps/api/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ScanText, Download } from "lucide-react";
import { BUTTON, FIELD } from "../../lib/constants/styles";
import { size } from "../../lib/utils/models";
import type { Attachment } from "../../lib/types/chat";
import { ocr } from "../../lib/utils/files";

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
      const channel = new Channel<number>();
      channel.onmessage = setProgress;
      await invoke("install_vision", { id: model, progress: channel });
      await client.invalidateQueries({ queryKey: ["vision", model] });
    },
  });
  return { id, status, install, progress };
}

export default function ImageTools({
  file,
  vision: v,
  attach,
  busy,
}: {
  file: Attachment;
  vision: ReturnType<typeof useVision>;
  attach: (f: Attachment) => void;
  busy: boolean;
}) {
  const extract = useMutation({
    mutationFn: async () => {
      const text = await ocr(file.image!);
      if (!text.trim()) throw Error("No text found. Try a clearer crop.");
      return text;
    },
  });
  const { id, status, install, progress } = v;
  const adapter = status.data;
  const error =
    extract.error || (!file.asText && (status.error || install.error));
  return (
    <div className="w-full space-y-2 px-2 text-sm">
      {file.image && (
        <div className="flex flex-wrap items-center gap-3">
          <img
            className="size-16 rounded-lg object-contain bg-canvas"
            alt="Attachment preview"
            src={"data:image/png;base64," + file.image}
          />
          <div className="min-w-0 flex-1">
            {file.asText ? (
              <button
                type="button"
                className={BUTTON + " text-ember min-h-control"}
                disabled={busy}
                onClick={() => attach({ ...file, asText: false })}
              >
                Use image instead
              </button>
            ) : (
              <>
                {adapter?.installed ? (
                  <p className="text-muted">Vision · Ask about this image</p>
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
                <button
                  type="button"
                  className={BUTTON + " text-ember min-h-control"}
                  disabled={busy || extract.isPending}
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
        <label className="block text-muted">
          Extracted text · Check before sending
          <textarea
            className={FIELD + " mt-1.5 resize-y text-ink"}
            value={file.text}
            disabled={busy}
            onChange={(e) => attach({ ...file, text: e.target.value })}
          />
        </label>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {String(error)}
        </p>
      )}
    </div>
  );
}
