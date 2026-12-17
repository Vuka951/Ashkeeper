import ImageDownloads from "../canvas/ImageDownloads";
import type { CanvasState } from "../../lib/queries/useCanvas";
import type { ImageModel } from "../../lib/constants/canvas";
import { Check, Download, FolderOpen } from "lucide-react";
import { installedModel, quickDownloads } from "../../lib/constants/downloads";
import { ACTION, ROW } from "../../lib/constants/styles";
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
      {catalog.map(({ name, variant, description, bytes, local }) => {
        const active = install.active === variant;
        const chosen = local && local.id === selected?.id;
        return (
          <div key={variant} className="border-b border-line py-3">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h4 className="font-medium">{name}</h4>
                <p className="mt-1 text-caption text-muted">{description}</p>
              </div>
              {local ? (
                <button
                  className={ROW + " w-auto! shrink-0 text-ember!"}
                  aria-label={(chosen ? "Selected " : "Use ") + name}
                  aria-pressed={!!chosen}
                  onClick={() => choose(local.id)}
                >
                  {chosen && <Check size={16} />}
                  {chosen ? "Selected" : "Use model"}
                </button>
              ) : (
                <button
                  className={ACTION + " shrink-0"}
                  disabled={!!install.active || canvas.download.isPending}
                  aria-label={"Download " + name + " · " + size(bytes)}
                  onClick={() => install.start(variant)}
                >
                  <Download size={16} />
                  {active ? "Downloading…" : "Download " + size(bytes)}
                </button>
              )}
            </div>
            {local && (
              <p className="mt-1 text-caption text-muted tabular-nums">
                Installed · {size(local.size)}
              </p>
            )}
            {active && (
              <div role="status" className="mt-3 text-caption text-muted">
                <progress
                  className="block h-1.5 w-full accent-ember"
                  aria-label={name + " download"}
                  max={bytes}
                  value={install.progress}
                />
                <p className="mt-2 tabular-nums">
                  {size(install.progress)} of {size(bytes)} · You can close the
                  library.
                </p>
              </div>
            )}
          </div>
        );
      })}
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
      <section className="mt-4">
        <ImageDownloads
          canvas={canvas}
          open={openCanvas}
          busy={!!install.active}
        />
      </section>
    </Sheet>
  );
}
