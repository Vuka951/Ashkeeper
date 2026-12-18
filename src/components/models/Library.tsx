import { useState } from "react";
import Catalog from "./Catalog";
import { useQuery } from "@tanstack/react-query";
import { bookOptions } from "../../lib/queries/projects";
import { Search, BookOpen } from "lucide-react";
import Remove from "./Remove";
import QuickDownload from "./QuickDownload";
import ImageDownloads from "../canvas/ImageDownloads";
import type { CanvasState } from "../../lib/queries/useCanvas";
import { type CanvasAsset } from "../../lib/constants/canvas";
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
      <div className="border-y border-line py-3 text-sm">
        <button
          className={ROW}
          disabled={!!install.active}
          onClick={openDocuments}
        >
          <BookOpen size={18} className="shrink-0 text-lilac" />
          <span className="text-left">Qwen3 Embedding 0.6B</span>
          <span className="ml-auto text-ember">
            {shelves.data?.installed ? "Open Library" : "Set up"}
          </span>
        </button>
        <p className="px-3 text-caption text-muted">
          {shelves.data?.installed ? "Installed · 639 MB" : "639 MB"} · Finds
          passages in Library. Your chat model writes the answer.
        </p>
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
