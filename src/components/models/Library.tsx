import Remove from "./Remove";
import QuickDownload from "./QuickDownload";
import ImageDownloads from "../canvas/ImageDownloads";
import type { CanvasState } from "../../lib/queries/useCanvas";
import { mapLoras, type CanvasAsset } from "../../lib/constants/canvas";
import { Check, FolderOpen } from "lucide-react";
import { installedModel, quickDownloads } from "../../lib/constants/downloads";
import { ROW } from "../../lib/constants/styles";
import type { ModelInstall } from "../../lib/queries/useModelInstall";
import { label, size } from "../../lib/utils/models";
import type { Model } from "../../lib/types/chat";
import Sheet from "../shared/Sheet";

export default function Library({
  models,
  selected,
  select,
  close,
  ready,
  install,
  canvas,
  openCanvas,
}: {
  models: Model[];
  selected?: Model;
  select: (id: string) => void;
  close: () => void;
  ready: boolean;
  install: ModelInstall;
  canvas: CanvasState;
  openCanvas: (id: CanvasAsset) => void;
}) {
  const catalog = quickDownloads.map((item) => ({
    ...item,
    local: installedModel(models, item.variant),
  }));
  const others = models.filter(
    (m) => !catalog.some((item) => item.local?.id === m.id),
  );
  function choose(id: string) {
    select(id);
    dismiss();
  }
  function dismiss() {
    install.dismiss();
    close();
  }
  return (
    <Sheet
      title="Model library"
      description="Download once, then work offline."
      close={dismiss}
    >
      {!ready && (
        <p role="alert" className="mb-4 text-sm text-danger">
          Install llama.cpp with llama-server on your PATH, then restart
          Ashkeeper.
        </p>
      )}
      <h3 className="mb-1 text-caption font-medium text-muted">
        Quick downloads
      </h3>
      <div role="list" aria-label="Quick downloads">
        {catalog.map(({ name, variant, description, bytes, local }) => (
          <QuickDownload
            key={variant}
            kind="Chat"
            removeId={local?.id}
            name={name}
            description={description}
            bytes={local?.size ?? bytes}
            installed={!!local}
            selected={!!local && local.id === selected?.id}
            disabled={!!install.active || canvas.download.isPending}
            progress={install.active === variant ? install.progress : undefined}
            onSelect={() => {
              if (local) choose(local.id);
            }}
            onDownload={() => install.start(variant)}
          />
        ))}
        <ImageDownloads
          canvas={canvas}
          open={openCanvas}
          busy={!!install.active}
        />
      </div>
      {canvas.status.data?.ready && (
        <section className="mt-5">
          <h3 className="text-sm font-medium">Map LoRAs</h3>
          <p className="mt-1 text-caption text-muted">
            These add-ons from Civitai need DreamShaper.
          </p>
          <div role="list" aria-label="Map LoRAs">
            {mapLoras.map(({ id, name, bytes, preset }) => (
              <QuickDownload
                key={id}
                kind="LoRA"
                removeId={id}
                name={name}
                bytes={bytes}
                description={preset}
                installed={!!canvas.status.data?.loras.includes(id)}
                disabled={!!install.active || canvas.download.isPending}
                progress={
                  canvas.download.isPending && canvas.download.variables === id
                    ? canvas.progress
                    : undefined
                }
                onSelect={() => openCanvas(id)}
                onDownload={() => canvas.download.mutate(id)}
              />
            ))}
          </div>
          {canvas.download.error &&
            mapLoras.some((a) => a.id === canvas.download.variables) && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {String(canvas.download.error)}
              </p>
            )}
        </section>
      )}
      {!!others.length && (
        <h3 className="mt-4 mb-1 text-caption font-medium text-muted">
          Other models
        </h3>
      )}
      {others.map((m) => (
        <div key={m.id} className="flex items-center">
          <button
            title={m.name}
            onClick={() => choose(m.id)}
            className={ROW + " min-w-0 mb-1 py-2"}
          >
            <span className="truncate">{label(m.name)}</span>
            <span className="ml-auto shrink-0 text-caption text-muted tabular-nums">
              {size(m.size)}
            </span>
            {selected?.id === m.id && (
              <Check size={16} className="text-ember" />
            )}
          </button>
          <Remove id={m.id} name={m.name} />
        </div>
      ))}
      <button
        disabled={!!install.active}
        onClick={() => install.start("add")}
        className={ROW + " mt-2 text-ember!"}
      >
        <FolderOpen size={17} /> Add a GGUF file
      </button>
      {install.error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {String(install.error)}
        </p>
      )}
    </Sheet>
  );
}
