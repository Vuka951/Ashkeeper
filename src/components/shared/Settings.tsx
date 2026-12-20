import {
  CloudOff,
  Database,
  Gauge,
  SlidersHorizontal,
  AudioLines,
  Bookmark,
  Boxes,
  Flame,
  BookOpen,
  ChevronRight,
} from "lucide-react";
import Sheet from "./Sheet";
import { ROW } from "../../lib/constants/styles";
import type { Panel } from "../../lib/types/chat";
export default function Settings({
  open,
  close,
}: {
  open: (p: Panel) => void;
  close: () => void;
}) {
  return (
    <Sheet
      title="Settings"
      description="Choose your tools and what the Keeper remembers."
      close={close}
    >
      {(
        [
          [
            "offline",
            CloudOff,
            "Offline readiness",
            "Check your tools and get missing files",
          ],
          [
            "models",
            Boxes,
            "Model library",
            "Download and manage local models",
          ],
          [
            "controls",
            Gauge,
            "Model controls",
            "Context, reply length and performance",
          ],
          [
            "voice",
            AudioLines,
            "Voice",
            "Dictation, conversation and playback",
          ],
          ["memories", Bookmark, "Memories", "Global and project notes"],
          ["cinders", Flame, "Cinders", "Reusable instructions for chat"],
          [
            "setup",
            SlidersHorizontal,
            "Setup",
            "Choose tools and download recommended models",
          ],
          [
            "data",
            Database,
            "Data and storage",
            "Backups, retention and model folders",
          ],
          ["guide", BookOpen, "Ashkeeper guide", "Read the offline handbook"],
        ] as const
      ).map(([id, Icon, name, detail]) => (
        <button
          key={id}
          className={ROW + " py-3 text-left"}
          aria-label={name}
          onClick={() => open(id)}
        >
          <Icon size={18} className="text-ember" />
          <span className="flex-1">
            {name}
            <span className="block text-caption text-muted">{detail}</span>
          </span>
          <ChevronRight size={16} className="text-muted" />
        </button>
      ))}
    </Sheet>
  );
}
