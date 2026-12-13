import * as Menu from "@radix-ui/react-dropdown-menu";
import { ChevronDown, Check, Box, Settings2 } from "lucide-react";
import type { Model } from "../../lib/types/chat";
import { BUTTON, ROW } from "../../lib/constants/styles";
import { label } from "../../lib/utils/models";
export default function ModelMenu({
  models,
  selected,
  select,
  manage,
  busy,
}: {
  models: Model[];
  selected?: Model;
  select: (id: string) => void;
  manage: () => void;
  busy: boolean;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        disabled={busy}
        className={BUTTON + " h-10 min-w-0 px-3 hover:bg-raised"}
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
          className="z-20 max-h-80 w-72 overflow-auto rounded-xl border border-edge bg-raised p-1.5 shadow-xl"
        >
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
