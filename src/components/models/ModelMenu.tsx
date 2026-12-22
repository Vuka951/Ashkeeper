import MediaModelMenu from "./MediaModelMenu";
import type { Voice } from "../../lib/queries/useVoice";
import { installedModel, quickDownloads } from "../../lib/constants/downloads";
import type { ModelInstall } from "../../lib/queries/useModelInstall";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { ChevronDown, Check, Download, Box, Settings2 } from "lucide-react";
import type { Model } from "../../lib/types/chat";
import { BUTTON, ROW } from "../../lib/constants/styles";
import { label, size } from "../../lib/utils/models";
export default function ModelMenu({
  models,
  voice,
  voiceSettings,
  selected,
  select,
  manage,
  busy,
  install,
  imageDownloading,
}: {
  models: Model[];
  voice: Voice;
  voiceSettings: () => void;
  selected?: Model;
  select: (id: string) => void;
  manage: () => void;
  busy: boolean;
  install: ModelInstall;
  imageDownloading: boolean;
}) {
  const missing = quickDownloads.filter(
    (item) => !installedModel(models, item.variant),
  );
  return (
    <Menu.Root>
      <Menu.Trigger
        title="Choose chat, image, music, sound and voice models"
        disabled={busy}
        className={BUTTON + " h-control min-w-0 px-3 hover:bg-raised"}
      >
        <Box size={17} className="shrink-0 text-muted" />
        <span className="truncate">
          {selected ? label(selected.name) : "Choose model"}
        </span>
        <ChevronDown size={16} className="shrink-0 text-muted" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="start"
          sideOffset={6}
          className="z-20 max-h-80 w-60 sm:w-72 overflow-auto rounded-xl border border-edge bg-raised p-1.5 shadow-xl"
        >
          <Menu.Label className="px-3 py-1 text-caption text-muted">
            Chat
          </Menu.Label>
          {models.map((m) => (
            <Menu.Item
              className={
                ROW + " data-highlighted:bg-hover data-highlighted:outline-none"
              }
              key={m.id}
              onSelect={() => select(m.id)}
            >
              <span className="flex-1 truncate" title={m.name}>
                {label(m.name)}
              </span>
              {m.id === selected?.id && (
                <Check size={16} className="text-ember" />
              )}
            </Menu.Item>
          ))}
          {models.length > 0 && (
            <Menu.Separator className="my-1 border-b border-line" />
          )}
          <MediaModelMenu
            voice={voice}
            manage={manage}
            settings={voiceSettings}
          />
          {missing.length > 0 && (
            <Menu.Label className="px-3 py-1 text-caption text-muted">
              Quick downloads
            </Menu.Label>
          )}
          {missing.map(({ variant, name, bytes }) => {
            const active = install.active === variant;
            return (
              <Menu.Item
                key={variant}
                aria-label={
                  (active ? "View download for " : "Download ") +
                  name +
                  " · " +
                  size(bytes)
                }
                disabled={imageDownloading || (!!install.active && !active)}
                onSelect={() => {
                  manage();
                  if (!install.active) install.start(variant);
                }}
                className={
                  ROW +
                  " data-disabled:opacity-50 data-highlighted:bg-hover data-highlighted:outline-none"
                }
              >
                <Download size={16} className="text-ember" />
                {name}
                <span className="ml-auto text-caption text-muted tabular-nums">
                  {active
                    ? Math.floor((install.progress / bytes) * 100) + "%"
                    : size(bytes)}
                </span>
              </Menu.Item>
            );
          })}
          <Menu.Item
            onSelect={manage}
            className={
              ROW +
              " text-muted! data-highlighted:bg-hover data-highlighted:outline-none"
            }
          >
            <Settings2 size={16} />
            Manage models
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
