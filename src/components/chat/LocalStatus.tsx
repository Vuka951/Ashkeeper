import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { BUTTON } from "../../lib/constants/styles";
import Load from "../shared/Load";

export default function LocalStatus() {
  const [watch, show] = useState(false);
  return (
    <button
      title={
        watch
          ? "Hide CPU and memory usage"
          : "Chats stay on this device. Click to monitor CPU and memory."
      }
      aria-label="Show system load"
      aria-pressed={watch}
      className={
        BUTTON + " min-h-control shrink-0 px-2 text-muted hover:bg-hover"
      }
      onClick={() => show(!watch)}
    >
      <ShieldCheck size={16} className="text-success" />
      {watch ? (
        <Load />
      ) : (
        <span className="hidden text-caption md:inline">Local only</span>
      )}
    </button>
  );
}
