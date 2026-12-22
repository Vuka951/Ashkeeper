import { useDownloads, pending } from "../../lib/queries/downloads";
import { BookOpen, ScanEye, Mic, AudioLines, Music, Zap } from "lucide-react";
import { ROW } from "../../lib/constants/styles";
import type { useAssets, Asset } from "../../lib/queries/useAssets";
import { size } from "../../lib/utils/models";
import InstallStatus from "../shared/InstallStatus";
import Remove from "./Remove";

const icons = {
  encoder: BookOpen,
  vision: ScanEye,
  whisper: Mic,
  kokoro: AudioLines,
  music: Music,
  sfx: Zap,
};
const groups = [
  ["Search and vision", ["encoder", "vision"]],
  ["Voice", ["whisper", "kokoro"]],
  ["Studio · Stable Audio 3", ["music", "sfx"]],
] as const;
const display = (n: number) =>
  n >= 100e6 && n < 1e9 ? Math.round(n / 1e6) + " MB" : size(n);

type Props = {
  assets: ReturnType<typeof useAssets>;
  busy: boolean;
  openDocuments: () => void;
};
export function FeatureRow({
  item,
  assets,
  busy,
  openDocuments,
}: Props & { item: Asset }) {
  const {
    install,
    progress,
    query: { data },
  } = assets;

  const { id, name, kind, installed, blocked, disk } = item;
  const Icon = icons[kind];
  const queued = useDownloads().find(
    (job) =>
      pending(job) &&
      job.key ===
        {
          encoder: "install_encoder:{}",
          whisper: "download_whisper:{}",
          kokoro: "download_kokoro:{}",
          vision: "install_vision:" + JSON.stringify({ id: item.model }),
          music: 'studio_install:{"kind":"music"}',
          sfx: 'studio_install:{"kind":"sfx"}',
        }[kind],
  );
  const active = !!queued || (install.isPending && install.variables.id === id);
  const title = kind === "vision" ? "Vision for " + name : name;
  const audio = kind === "music" || kind === "sfx";
  const last =
    audio &&
    !data?.items.some(
      (v) => v.id !== id && (v.kind === "music" || v.kind === "sfx") && v.disk,
    );
  return (
    <div
      key={id}
      className="border-b border-line py-3 [@media(max-height:600px)]:py-2"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <InstallStatus
          state={
            active
              ? "Downloading"
              : installed
                ? "Installed"
                : blocked
                  ? "Unavailable"
                  : "Missing"
          }
        />
        <div className="min-w-0 flex-[1_1_11rem] wrap-anywhere">
          <h4 title={name} className="font-medium">
            {name}
          </h4>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-caption text-muted tabular-nums">
            <Icon size={14} className="shrink-0 text-lilac" />
            <span>
              {item.feature} ·{" "}
              {installed
                ? display(disk)
                : item.download
                  ? display(item.download)
                  : "Runtime"}
            </span>
          </div>
          {blocked && <p className="text-caption text-muted">{blocked}</p>}
          {!installed && !!disk && (
            <p className="text-caption text-muted">{display(disk)} on disk</p>
          )}
          {!installed && !blocked && !!item.python && (
            <p className="text-caption text-muted">
              Also needs Python · {display(item.python)}
            </p>
          )}
        </div>
        <div className="ml-auto flex max-w-full items-center gap-1">
          {" "}
          {installed && kind === "encoder" && (
            <button
              className={ROW + " w-auto! text-ember!"}
              disabled={busy}
              onClick={openDocuments}
            >
              Open Library
            </button>
          )}
          {!installed && !blocked && (
            <button
              className={ROW + " w-auto! shrink-0 text-ember!"}
              aria-label={"Download " + title}
              disabled={active}
              onClick={() => install.mutate(item)}
            >
              {queued?.state ?? (active ? "Installing…" : "Download")}
            </button>
          )}
          {disk > 0 && (
            <Remove
              id={"asset:" + id}
              name={title}
              disabled={busy}
              description={
                last
                  ? "This also removes Studio’s shared model files. Your saved audio stays in Studio."
                  : kind === "encoder"
                    ? "Library search will need this model again. Your documents and index stay here."
                    : kind === "kokoro"
                      ? "This removes the whole Kokoro voice pack, including Emma and Michael. System voices stay available."
                      : "This removes the model files. You can download them again. Saved work stays here."
              }
            />
          )}
        </div>
      </div>
      {active && (
        <progress
          className="mt-2 block h-1.5 w-full accent-ember"
          aria-label={title + " download"}
          value={(queued?.bytes ?? progress) || undefined}
          max={item.download || 1}
        />
      )}
      {install.error && install.variables.id === id && (
        <p role="alert" className="text-sm text-danger wrap-anywhere">
          {String(install.error)}
        </p>
      )}
    </div>
  );
}
export default function FeatureModels(props: Props) {
  const { query } = props.assets;
  const data = query.data;
  if (!data) return null;
  return (
    <>
      {groups.map(([group, kinds]) => (
        <section key={group} aria-label={group}>
          <h3 className="mt-4 text-caption font-medium text-muted">{group}</h3>
          {data.items
            .filter((item) => kinds.some((k) => k === item.kind))
            .map((item) => (
              <FeatureRow key={item.id} item={item} {...props} />
            ))}
          {kinds[0] === "encoder" &&
            !data.items.some((item) => item.kind === "vision") && (
              <p className="mt-2 text-caption text-muted">
                Download a compatible Qwen chat model to add vision.
              </p>
            )}
          {kinds[0] === "music" && (
            <p className="mt-2 text-caption text-muted">
              {data.shared
                ? display(data.shared) +
                  " shared by Studio models · counted once"
                : "The first download includes Studio’s shared files."}
            </p>
          )}
        </section>
      ))}
    </>
  );
}
