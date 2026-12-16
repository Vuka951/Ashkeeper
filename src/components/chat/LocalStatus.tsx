import { ShieldCheck } from "lucide-react";

export default function LocalStatus() {
  return (
    <span
      title="Chats are stored on this device"
      className="ml-auto flex h-control shrink-0 items-center gap-1.5 px-2 text-caption text-muted"
    >
      <ShieldCheck size={16} />
      Local only
    </span>
  );
}
