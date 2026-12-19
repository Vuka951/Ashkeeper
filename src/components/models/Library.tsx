import { useState } from "react";
import Catalog from "./Catalog";
import FeatureModels from "./FeatureModels";
import { useAssets } from "../../lib/queries/useAssets";
import { Search, HardDrive } from "lucide-react";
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
  const assets = useAssets();
  const busy = !!install.active || canvas.download.isPending || assets.busy;
  const [browse, setBrowse] = useState<"chat" | "images" | "loras">();
  const catalog = quickDownloads.map((item) => ({
    ...item,
    local: installedModel(models, item.variant),
  }));
  const others = models.filter(
    (m) => !catalog.some((item) => item.local?.id === m.id),
  );
  const images = canvas.status.data;
  const extras = [
    ...(images?.checkpoints ?? []).map((m) => ({ ...m, type: "Image model" })),
    ...(images?.community ?? []).map((m) => ({ ...m, type: "LoRA" })),
  ];
  const files = assets.query.data;
  const included = imageModels.filter((m) => images?.installed.includes(m.id));
  const total =
    models.reduce((a, m) => a + m.size, 0) +
    [...included, ...extras].reduce((a, m) => a + m.bytes, 0) +
    (files?.total ?? 0);
  const inventory = [
    ...catalog.map((item) => !!item.local),
    ...(images?.ready
      ? imageModels.map((item) => images.installed.includes(item.id))
      : included.map(() => true)),
    ...(files?.items ?? [])
      .filter((i) => i.installed || !i.blocked)
      .map((i) => i.installed),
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
      wide
      title="Model library"
      description="Model sizes include linked files and exclude runtimes and saved work."
      close={dismiss}
    >
      {!ready && (
        <p role="alert" className="mb-4 text-sm text-danger">
          Install llama.cpp with llama-server on your PATH, then restart
          Ashkeeper.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium tabular-nums">
          <HardDrive size={17} className="text-lilac" />
          {files && images
            ? size(total) + " on disk"
            : "Storage total unavailable"}
        </div>
        <InstallSummary
          unavailable={
            files?.items.filter((i) => !i.installed && i.blocked).length
          }
          installed={
            inventory.filter(Boolean).length + others.length + extras.length
          }
          missing={inventory.filter((v) => !v).length}
        />
      </div>
      <div className="grid gap-x-8 md:grid-cols-2">
        <div className="min-w-0">
          <h3 className="mt-4 text-caption font-medium text-muted">
            Quick downloads · Tested with 8 GB RAM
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
                disabled={busy}
                progress={
                  install.active === variant ? install.progress : undefined
                }
                onSelect={() => {
                  if (local) choose(local.id);
                }}
                onDownload={() => install.start(variant)}
              />
            ))}
            <ImageDownloads canvas={canvas} open={openCanvas} busy={busy} />
          </div>
          {[
            ...extras,
            ...(!images?.ready
              ? included.map((m) => ({
                  ...m,
                  title: m.name,
                  type: "Image model",
                }))
              : []),
          ].map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-3 border-b border-line py-2"
            >
              <InstallStatus state="Installed" />
              <div className="min-w-0 flex-1 wrap-anywhere">
                {m.title}
                <p className="text-caption text-muted">
                  {m.type} · {size(m.bytes)}
                </p>
              </div>
              <Remove disabled={busy} id={m.id} name={m.title} />
            </div>
          ))}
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
              <Remove disabled={busy} id={m.id} name={m.name} />
            </div>
          ))}
          <button
            disabled={busy}
            onClick={() => install.start("add")}
            className={ROW + " mt-2 text-ember!"}
          >
            <FolderOpen size={17} /> Add a GGUF file
          </button>
          {(["chat", "images", "loras"] as const).map((kind) => (
            <button
              key={kind}
              disabled={busy}
              className={ROW + " text-ember!"}
              onClick={() => setBrowse(kind)}
            >
              <Search size={16} />
              {
                {
                  chat: "Search Hugging Face",
                  images: "Browse image models",
                  loras: "Browse LoRAs",
                }[kind]
              }
            </button>
          ))}
          {browse && (
            <Sheet
              title={
                {
                  chat: "Hugging Face",
                  images: "Image models",
                  loras: "LoRAs",
                }[browse]
              }
              description={
                browse === "chat"
                  ? "Choose a repository, then a GGUF file."
                  : "Search Civitai by model family."
              }
              close={() => setBrowse(undefined)}
            >
              <Catalog
                chooseFamily
                image={browse === "images"}
                lora={browse === "loras"}
                installed={
                  browse === "chat"
                    ? models.map((m) => m.name)
                    : extras.map((m) => m.id)
                }
              />
            </Sheet>
          )}
          {install.error && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {String(install.error)}
            </p>
          )}
        </div>
        <div className="min-w-0">
          <FeatureModels
            assets={assets}
            busy={busy}
            openDocuments={openDocuments}
          />
        </div>
      </div>
    </Sheet>
  );
}
