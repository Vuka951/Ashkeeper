import Remove from "./Remove";
import InstallStatus from "../shared/InstallStatus";
import { MessageSquare, Paintbrush } from "lucide-react";
import { ROW } from "../../lib/constants/styles";
import { size } from "../../lib/utils/models";

type Props = {
  removeId?: string;
  kind: "Chat" | "Canvas";
  name: string;
  description: string;
  bytes: number;
  installed: boolean;
  selected?: boolean;
  progress?: number;
  state?: string;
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
  state,
  disabled,
  onSelect,
  onDownload,
}: Props) {
  const chat = kind === "Chat";
  const Icon = chat ? MessageSquare : Paintbrush;
  const active = progress !== undefined;
  const action = selected ? "Selected" : chat ? "Use model" : "Open Canvas";
  const label = selected
    ? "Selected " + name
    : chat
      ? "Use " + name
      : "Open " + name + " in Canvas";
  return (
    <div className="border-b border-line py-3 [@media(max-height:600px)]:py-2">
      <div className="flex items-center gap-3">
        <InstallStatus
          state={installed ? "Installed" : active ? "Downloading" : "Missing"}
        />
        <div className="min-w-0 flex-1">
          <h4 title={description} className="font-medium">
            {name}
          </h4>
          <div className="mt-1 flex items-center gap-1.5 text-caption text-muted tabular-nums">
            <span
              role="img"
              aria-label={kind}
              title={kind}
              className={chat ? "text-ember" : "text-lilac"}
            >
              <Icon size={14} aria-hidden="true" />
            </span>
            <span aria-hidden="true">{kind} · </span>
            {size(bytes)}
          </div>
        </div>
        {installed ? (
          <button
            className={ROW + " w-auto! shrink-0 text-ember!"}
            aria-label={label}
            aria-pressed={chat ? !!selected : undefined}
            onClick={onSelect}
          >
            {action}
          </button>
        ) : (
          <button
            className={ROW + " w-auto! shrink-0 text-ember!"}
            disabled={disabled}
            aria-label={"Download " + name + " · " + size(bytes)}
            onClick={onDownload}
          >
            {active ? (state ?? "Downloading…") : "Download"}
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
