import QuickDownload from "./QuickDownload";
import ImageDownloads from "../canvas/ImageDownloads";
import type { CanvasState } from "../../lib/queries/useCanvas";
import type { ImageModel } from "../../lib/constants/canvas";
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
  openCanvas: (id: ImageModel) => void;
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
      description="Download from Hugging Face once, then work offline."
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
      {!!others.length && (
        <h3 className="mt-4 mb-1 text-caption font-medium text-muted">
          Other models
        </h3>
      )}
      {others.map((m) => (
        <button
          key={m.id}
          title={m.name}
          onClick={() => choose(m.id)}
          className={ROW + " mb-1 py-2"}
        >
          <span className="truncate">{label(m.name)}</span>
          <span className="ml-auto shrink-0 text-caption text-muted tabular-nums">
            {size(m.size)}
          </span>
          {selected?.id === m.id && <Check size={16} className="text-ember" />}
        </button>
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
