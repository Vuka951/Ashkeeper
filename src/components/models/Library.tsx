import { useDownloads, pending } from "../../lib/queries/downloads";
import { useQueryClient } from "@tanstack/react-query";
import { installStep } from "../../lib/queries/setup";
import { assetKeys } from "../../lib/queries/useAssets";
import { useState } from "react";
import Catalog from "./Catalog";
import FeatureModels, { FeatureRow } from "./FeatureModels";
import { useAssets } from "../../lib/queries/useAssets";
import ModelBatch from "./ModelBatch";
import { ListChecks, Search, HardDrive } from "lucide-react";
import Remove from "./Remove";
import QuickDownload from "./QuickDownload";
import { ImageNotice, ImageDownloadError } from "../canvas/ImageDownloads";
import type { CanvasState } from "../../lib/queries/useCanvas";
import { imageModels, type CanvasAsset } from "../../lib/constants/canvas";
import { Check, FolderOpen } from "lucide-react";
import { installedModel, quickDownloads } from "../../lib/constants/downloads";
import { BUTTON, ROW } from "../../lib/constants/styles";
import type { ModelInstall } from "../../lib/queries/useModelInstall";
import { label, size } from "../../lib/utils/models";
import type { Model } from "../../lib/types/chat";
import InstallStatus, { InstallSummary } from "../shared/InstallStatus";
import LibraryFilters, {
  defaults,
  findModels,
  statusOf,
  type Entry,
} from "./LibraryFilters";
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
  const client = useQueryClient();
  const jobs = useDownloads().filter(pending);
  function transfer(id: string) {
    return jobs.find((j) => j.key.endsWith(JSON.stringify({ variant: id })));
  }
  async function addQuick(
    id: "2B" | "4B" | CanvasAsset,
    name: string,
    bytes: number,
  ) {
    try {
      await installStep(
        { id, name, bytes, installed: false },
        undefined,
        () => {},
      );
    } catch {
      return;
    } // The queue keeps the error alongside the model.
    await Promise.all(
      ["models", "canvas", ...assetKeys].map((key) =>
        client.invalidateQueries({ queryKey: [key] }),
      ),
    );
  }
  const [batch, setBatch] = useState(false);
  const busy =
    !!install.active ||
    canvas.download.isPending ||
    assets.busy ||
    jobs.length > 0;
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
  const [filters, setFilters] = useState(defaults);
  const filtering = !!(
    filters.query.trim() ||
    filters.type ||
    filters.status ||
    filters.sort
  );
  const quick: Entry[] = catalog.map(
    ({ name, variant, description, bytes, local }) => ({
      id: variant,
      removeId: local?.id,
      installId: variant,
      type: "Chat",
      name,
      keywords: [description, local?.name, "GGUF"].join(" "),
      bytes: local?.size ?? bytes,
      installed: !!local,
      row: (
        <QuickDownload
          key={variant}
          kind="Chat"
          removeId={local?.id}
          name={name}
          description={description}
          bytes={local?.size ?? bytes}
          installed={!!local}
          selected={!!local && local.id === selected?.id}
          disabled={local ? busy : !!transfer(variant)}
          progress={transfer(variant)?.bytes}
          state={transfer(variant)?.state}
          onSelect={() => {
            if (local) choose(local.id);
          }}
          onDownload={() =>
            busy || jobs.length
              ? void addQuick(variant, name, bytes)
              : install.start(variant)
          }
        />
      ),
    }),
  );
  if (images?.ready)
    for (const m of imageModels) {
      const installed = images.installed.includes(m.id);
      quick.push({
        id: m.id,
        removeId: m.id,
        installId: m.id,
        type: "Images",
        name: m.name,
        keywords: "Canvas " + m.description,
        bytes: m.bytes,
        installed,
        row: (
          <QuickDownload
            key={m.id}
            kind="Canvas"
            removeId={m.id}
            name={m.name}
            bytes={m.bytes}
            installed={installed}
            description={m.description}
            disabled={installed ? busy : !!transfer(m.id)}
            progress={transfer(m.id)?.bytes}
            state={transfer(m.id)?.state}
            onSelect={() => openCanvas(m.id)}
            onDownload={() =>
              busy || jobs.length
                ? void addQuick(m.id, m.name, m.bytes)
                : canvas.download.mutate(m.id)
            }
          />
        ),
      });
    }
  const art: Entry[] = [
    ...extras,
    ...(!images?.ready
      ? included.map((m) => ({ ...m, title: m.name, type: "Image model" }))
      : []),
  ].map((m) => ({
    id: m.id,
    removeId: m.id,
    type: m.type === "LoRA" ? "LoRAs" : "Images",
    name: m.title,
    keywords: "Canvas " + m.type,
    bytes: m.bytes,
    installed: true,
    row: (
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
    ),
  }));
  const imported: Entry[] = others.map((m) => ({
    id: m.id,
    removeId: m.id,
    type: "Chat",
    name: label(m.name),
    keywords: "GGUF " + m.name,
    bytes: m.size,
    installed: true,
    row: (
      <div key={m.id} className="flex items-center">
        <button
          title={m.name}
          onClick={() => choose(m.id)}
          className={ROW + " min-w-0 mb-1 py-2"}
        >
          <InstallStatus state="Installed" />
          <span className="min-w-0 text-left wrap-anywhere">
            {label(m.name)}
          </span>
          <span className="ml-auto shrink-0 text-caption text-muted tabular-nums">
            Chat · {size(m.size)}
          </span>
          {selected?.id === m.id && <Check size={16} className="text-ember" />}
        </button>
        <Remove disabled={busy} id={m.id} name={m.name} />
      </div>
    ),
  }));
  const featureProps = { assets, busy, openDocuments };
  const features: Entry[] = (files?.items ?? []).map((item) => ({
    id: "asset:" + item.id,
    removeId: "asset:" + item.id,
    installId: item.kind,
    model: item.model,
    python: item.python,
    disk: item.disk,
    name: item.name,
    type: (
      {
        vision: "Vision",
        encoder: "Library search",
        whisper: "Dictation",
        kokoro: "Voice",
        music: "Studio",
        sfx: "Studio",
      } as const
    )[item.kind],
    keywords: [
      item.feature,
      item.kind,
      item.kind === "music" || item.kind === "sfx"
        ? "Stable Audio 3"
        : item.kind === "whisper"
          ? "Voice speech to text"
          : item.kind === "kokoro"
            ? "text to speech"
            : "",
    ].join(" "),
    bytes: item.installed ? item.disk : item.download,
    installed: item.installed,
    blocked: item.blocked,
    row: <FeatureRow item={item} key={item.id} {...featureProps} />,
  }));
  const inventory = [...quick, ...art, ...imported, ...features];
  const results = findModels(inventory, filters);
  function choose(id: string) {
    select(id);
    dismiss();
  }
  function dismiss() {
    install.dismiss();
    close();
  }
  if (batch && files)
    return (
      <ModelBatch
        inventory={inventory}
        files={files}
        initial={filters}
        close={() => setBatch(false)}
      />
    );
  return (
    <Sheet
      wide
      title="Model library"
      description="Sizes include linked files and exclude runtimes and saved work."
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
            inventory.filter((i) => statusOf(i) === "Unavailable").length
          }
          installed={inventory.filter((i) => i.installed).length}
          missing={inventory.filter((i) => statusOf(i) === "Missing").length}
        />
        <button
          className={BUTTON + " text-ember min-h-control px-2 hover:bg-hover"}
          disabled={
            !files || !images || assets.query.isError || canvas.status.isError
          }
          onClick={() => setBatch(true)}
        >
          <ListChecks size={17} />
          Select models
        </button>
      </div>
      <LibraryFilters
        value={filters}
        change={setFilters}
        count={filtering ? results.length : undefined}
      />
      <ImageNotice canvas={canvas} />
      <ImageDownloadError canvas={canvas} />
      {assets.query.isError ? (
        <p role="alert">
          Couldn’t check feature models.{" "}
          <button className={ROW} onClick={() => void assets.query.refetch()}>
            Try again
          </button>
        </p>
      ) : (
        !files && <p className="text-sm text-muted">Checking feature models…</p>
      )}
      {filtering && (
        <div role="list" aria-label="Matching models">
          {results.map((entry) => (
            <div role="listitem" key={entry.id}>
              {entry.row}
            </div>
          ))}
        </div>
      )}
      <div
        className={
          filtering
            ? ""
            : "grid gap-x-6 grid-cols-[repeat(auto-fit,minmax(min(100%,25rem),1fr))]"
        }
      >
        <div className="min-w-0">
          {!filtering && (
            <>
              <h3 className="mt-4 text-caption font-medium text-muted">
                Quick downloads · Tested with 8 GB RAM
              </h3>
              <div role="list" aria-label="Quick downloads">
                {quick.map((entry) => (
                  <div role="listitem" key={entry.id}>
                    {entry.row}
                  </div>
                ))}
              </div>
              {art.map((entry) => entry.row)}
              {!!others.length && (
                <h3 className="mt-4 mb-1 text-caption font-medium text-muted">
                  Other models
                </h3>
              )}
              {imported.map((entry) => entry.row)}
            </>
          )}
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
        {!filtering && (
          <div className="min-w-0">
            <FeatureModels {...featureProps} />
          </div>
        )}
      </div>
    </Sheet>
  );
}
