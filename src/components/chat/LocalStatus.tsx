import * as Menu from "@radix-ui/react-dropdown-menu";
import { ShieldCheck, Unplug } from "lucide-react";
import { ROW } from "../../lib/constants/styles";
import type { ChatTools } from "../../lib/queries/useChatTools";

export default function LocalStatus({
  tools,
  busy,
}: {
  tools: ChatTools;
  busy: boolean;
}) {
  const label = (
    <>
      <ShieldCheck size={16} />
      Local only
    </>
  );
  const style =
    "ml-auto flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-caption text-muted";
  if (!tools.folder)
    return (
      <span title="Chats are stored on this device" className={style}>
        {label}
      </span>
    );
  return (
    <Menu.Root>
      <Menu.Trigger
        disabled={busy}
        title="Manage folder access"
        className={style + " cursor-pointer hover:bg-raised hover:text-ink"}
      >
        {label}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          sideOffset={4}
          className="z-20 w-72 rounded-xl border border-edge bg-raised p-1.5 shadow-xl"
        >
          <Menu.Label className="px-3 py-2 text-sm wrap-anywhere">
            <span className="mb-1 block text-caption text-muted">
              Folder for this chat
            </span>
            {tools.folder.path}
          </Menu.Label>
          <Menu.Item
            className={
              ROW + " data-highlighted:bg-hover data-highlighted:outline-none"
            }
            onSelect={tools.clear}
          >
            <Unplug size={16} />
            Disconnect
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
