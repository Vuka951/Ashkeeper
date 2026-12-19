import { useState } from "react";
import Catalog from "./Catalog";
import { useQuery } from "@tanstack/react-query";
import { bookOptions } from "../../lib/queries/projects";
import { Search, BookOpen } from "lucide-react";
import Remove from "./Remove";
import QuickDownload from "./QuickDownload";
import ImageDownloads from "../canvas/ImageDownloads";
import type { CanvasState } from "../../lib/queries/useCanvas";
import { imageModels, type CanvasAsset } from "../../lib/constants/canvas";
import { Check, FolderOpen } from "lucide-react";
import { installedModel, quickDownloads } from "../../lib/constants/downloads";
import { ROW } from "../../lib/constants/styles";
import type { ModelInstall } from "../../lib/queries/useModelInstall";
import { label, size } from "../../lib/utils/models";
import type { Model } from "../../lib/types/chat";
import InstallStatus, { InstallSummary } from "../shared/InstallStatus";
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
  openDocuments,
}: {
  models: Model[];
  selected?: Model;
  select: (id: string) => void;
  close: () => void;
  ready: boolean;
  install: ModelInstall;
  canvas: CanvasState;
  openDocuments: () => void;
  openCanvas: (id: CanvasAsset) => void;
}) {
  const shelves = useQuery(bookOptions);
  const [browse, setBrowse] = useState(false);
  const catalog = quickDownloads.map((item) => ({
    ...item,
    local: installedModel(models, item.variant),
  }));
  const others = models.filter(
    (m) => !catalog.some((item) => item.local?.id === m.id),
  );
  const images = canvas.status.data;
  const inventory = [
    ...(shelves.data && !shelves.isError ? [shelves.data.installed] : []),
    ...catalog.map((item) => !!item.local),
    ...(images?.ready
      ? imageModels.map((item) => images.installed.includes(item.id))
      : []),
  ];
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
      description="Quick downloads are lightweight models tested with 8 GB of RAM. Search for larger models below."
      close={dismiss}
    >
      {!ready && (
        <p role="alert" className="mb-4 text-sm text-danger">
          Install llama.cpp with llama-server on your PATH, then restart
          Ashkeeper.
        </p>
      )}
      <InstallSummary
        installed={inventory.filter(Boolean).length + others.length}
        missing={inventory.filter((v) => !v).length}
      />
      <h3 className="mt-4 text-caption font-medium text-muted">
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
      <div className="flex items-center gap-3 border-b border-line py-3">
        <InstallStatus
          state={
            shelves.isError
              ? "Unavailable"
              : !shelves.data
                ? "Checking"
                : shelves.data.installed
                  ? "Installed"
                  : "Missing"
          }
        />
        <div className="min-w-0 flex-1">
          <h4 className="font-medium">Qwen3 Embedding 0.6B</h4>
          <p className="mt-1 flex items-center gap-1.5 text-caption text-muted">
            <BookOpen size={14} className="text-lilac" />
            Library search · 639 MB
          </p>
        </div>
        <button
          className={ROW + " w-auto! shrink-0 text-ember!"}
          disabled={!!install.active || shelves.isPending}
          onClick={openDocuments}
        >
          {shelves.isError
            ? "Check Library"
            : shelves.data?.installed
              ? "Open Library"
              : "Set up"}
        </button>
      </div>
      <button
        className={ROW + " mt-2 text-ember!"}
        onClick={() => setBrowse(true)}
      >
        <Search size={17} />
        Search Hugging Face
      </button>
      {browse && (
        <Sheet
          title="Hugging Face"
          description="Find a chat model, then choose a GGUF file. Community models may need a newer engine."
          close={() => setBrowse(false)}
        >
          <Catalog installed={models.map((m) => m.name)} />
        </Sheet>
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
            <InstallStatus state="Installed" />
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
