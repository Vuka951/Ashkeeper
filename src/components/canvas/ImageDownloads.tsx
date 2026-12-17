import QuickDownload from "../models/QuickDownload";
import { Download } from "lucide-react";
import {
  canvasAssets,
  imageModels,
  type ImageModel,
} from "../../lib/constants/canvas";
import { ACTION, ROW } from "../../lib/constants/styles";
import type { CanvasState } from "../../lib/queries/useCanvas";
import { size } from "../../lib/utils/models";

export default function ImageDownloads({
  canvas,
  open,
  busy,
}: {
  canvas: CanvasState;
  open?: (id: ImageModel) => void;
  busy: boolean;
}) {
  const { status, download } = canvas;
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
  return (
    <>
      {!open && (
        <h3 className="text-caption font-medium text-muted">Quick downloads</h3>
      )}
      {imageModels.map(({ id, name, bytes, description }) => {
        const active = download.isPending && download.variables === id;
        const installed = status.data.installed.includes(id);
        if (open)
          return (
            <QuickDownload
              key={id}
              kind="Canvas"
              removeId={id}
              name={name}
              bytes={bytes}
              installed={installed}
              description={description}
              disabled={busy || download.isPending}
              progress={active ? canvas.progress : undefined}
              onSelect={() => open(id)}
              onDownload={() => download.mutate(id)}
            />
          );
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
  const item = canvasAssets.find((m) => m.id === canvas.download.variables);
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
          : "Download " +
            (canvas.adapter
              ? ("shortName" in missing ? missing.shortName : "DreamShaper") +
                " · "
              : "") +
            size(missing.bytes)}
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
