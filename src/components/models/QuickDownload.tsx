import Remove from "./Remove";
import {
  Check,
  Download,
  Layers,
  MessageSquare,
  Paintbrush,
} from "lucide-react";
import { ROW } from "../../lib/constants/styles";
import { size } from "../../lib/utils/models";

type Props = {
  removeId?: string;
  kind: "Chat" | "Canvas" | "LoRA";
  name: string;
  description: string;
  bytes: number;
  installed: boolean;
  selected?: boolean;
  progress?: number;
  disabled: boolean;
  onSelect: () => void;
  onDownload: () => void;
};

export default function QuickDownload({
  removeId,
  kind,
  name,
  description,
  bytes,
  installed,
  selected,
  progress,
  disabled,
  onSelect,
  onDownload,
}: Props) {
  const chat = kind === "Chat";
  const Icon = chat ? MessageSquare : kind === "LoRA" ? Layers : Paintbrush;
  const active = progress !== undefined;
  const action = selected
    ? "Selected"
    : chat
      ? "Use model"
      : kind === "LoRA"
        ? "Use preset"
        : "Open Canvas";
  const label = selected
    ? "Selected " + name
    : chat
      ? "Use " + name
      : "Open " + name + " in Canvas";
  return (
    <div
      role="listitem"
      className="border-b border-line py-3 [@media(max-height:600px)]:py-2"
    >
      <div className="flex items-center gap-3">
        <span
          role="img"
          aria-label={kind}
          title={kind}
          className={chat ? "text-ember" : "text-lilac"}
        >
          <Icon size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h4
            title={installed ? description : undefined}
            className="font-medium"
          >
            {name}
          </h4>
          <p className="mt-1 text-caption text-muted tabular-nums">
            {installed
              ? (kind === "LoRA" ? description : "Installed") +
                " · " +
                size(bytes)
              : description}
          </p>
        </div>
        {installed ? (
          <button
            className={ROW + " w-auto! shrink-0 text-ember!"}
            aria-label={label}
            aria-pressed={chat ? !!selected : undefined}
            onClick={onSelect}
          >
            {selected && <Check size={16} />}
            {action}
          </button>
        ) : (
          <button
            className={ROW + " w-auto! shrink-0 text-ember!"}
            disabled={disabled}
            aria-label={"Download " + name + " · " + size(bytes)}
            onClick={onDownload}
          >
            <Download size={16} />
            {active ? "Downloading…" : "Download " + size(bytes)}
          </button>
        )}
        {installed && removeId && (
          <Remove id={removeId} name={name} disabled={disabled} />
        )}
      </div>
      {active && (
        <div role="status" className="mt-2 ml-8 text-caption text-muted">
          <progress
            className="mb-1.5 block h-1.5 w-full accent-ember"
            aria-label={name + " download"}
            max={bytes}
            value={progress}
          />
          {size(progress)} of {size(bytes)} · You can close the library.
        </div>
      )}
    </div>
  );
}
