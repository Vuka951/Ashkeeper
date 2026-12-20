import { Download } from "lucide-react";
import { imageModels } from "../../lib/constants/canvas";
import { ACTION, ROW } from "../../lib/constants/styles";
import type { CanvasState } from "../../lib/queries/useCanvas";
import { size } from "../../lib/utils/models";

export function ImageNotice({ canvas }: { canvas: CanvasState }) {
  const { status } = canvas;
  if (status.isError)
    return (
      <p role="alert" className="text-sm text-danger">
        Couldn’t load the image models.{" "}
        <button className={ROW} onClick={() => void status.refetch()}>
          Try again
        </button>
      </p>
    );
  if (!status.data) return <p role="status">Checking image models…</p>;
  if (!status.data.ready)
    return (
      <p role="alert" className="text-sm text-muted">
        Canvas needs the image engine. Install the full desktop app or add
        sd-cli to your PATH and restart.
      </p>
    );
  return null;
}
export default function ImageDownloads({
  canvas,
  busy,
}: {
  canvas: CanvasState;
  busy: boolean;
}) {
  const { status, download } = canvas;
  if (status.isError || !status.data?.ready)
    return <ImageNotice canvas={canvas} />;
  return (
    <>
      <h3 className="text-caption font-medium text-muted">Quick downloads</h3>
      {imageModels.map(({ id, name, bytes, description }) => {
        const active = download.isPending && download.variables === id;
        return (
          <div key={id} className="border-b border-line py-3 last:border-0">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-medium">{name}</h4>
                <p className="mt-1 text-caption text-muted">{description}</p>
              </div>
              <button
                className={ROW + " w-auto! shrink-0 text-ember!"}
                aria-label={"Download " + name + " · " + size(bytes)}
                disabled={busy || download.isPending}
                onClick={() => download.mutate(id)}
              >
                <Download size={16} />
                {active ? "Downloading…" : size(bytes)}
              </button>
            </div>
            {active && <ImageProgress canvas={canvas} />}
          </div>
        );
      })}
      <ImageDownloadError canvas={canvas} />
    </>
  );
}
export function ImageDownloadError({ canvas }: { canvas: CanvasState }) {
  const { download } = canvas;
  return (
    <>
      {download.error &&
        imageModels.some((m) => m.id === download.variables) && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {String(download.error)}
          </p>
        )}
    </>
  );
}
export function ImageProgress({ canvas }: { canvas: CanvasState }) {
  const item = imageModels.find((m) => m.id === canvas.download.variables);
  if (!item || !canvas.download.isPending) return null;
  return (
    <div role="status" className="mt-3 text-caption text-muted">
      <progress
        className="mb-2 block h-1.5 w-full accent-ember"
        aria-label={item.name + " download"}
        max={item.bytes}
        value={canvas.progress}
      />
      {item.name} · {size(canvas.progress)} of {size(item.bytes)}
    </div>
  );
}
export function DownloadSelected({
  canvas,
  busy,
}: {
  canvas: CanvasState;
  busy: boolean;
}) {
  const { download, missing } = canvas;
  if (!missing) return null;
  return (
    <>
      <button
        type="button"
        className={ACTION + " w-full"}
        disabled={busy || download.isPending}
        onClick={() => download.mutate(missing.id)}
      >
        <Download size={16} />
        {download.isPending
          ? "Downloading…"
          : "Download " + size(missing.bytes)}
      </button>
      {busy && (
        <p className="mt-2 text-caption text-muted">
          Wait for your chat model download to finish.
        </p>
      )}
      {download.error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {String(download.error)}
        </p>
      )}
    </>
  );
}
