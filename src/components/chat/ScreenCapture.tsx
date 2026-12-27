import { useEffect, useRef, useState } from "react";
import { Monitor } from "lucide-react";
import { BUTTON } from "../../lib/constants/styles";
import { oneFrame } from "../../lib/utils/screenCapture";
import type { Picture } from "../../lib/types/chat";
import ScreenReview from "./ScreenReview";

export default function ScreenCapture({
  attach,
  attachText,
  model,
}: {
  model?: string;
  attachText: (text: string) => void;
  attach: (p: Picture) => void;
}) {
  const request = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [frame, setFrame] = useState<HTMLCanvasElement>();
  const [failed, setFailed] = useState(false);
  useEffect(() => () => request.current?.abort(), []);
  if (typeof navigator.mediaDevices?.getDisplayMedia !== "function")
    return (
      <span className="text-sm text-muted">
        To share your screen, paste a screenshot in chat.
      </span>
    );
  async function pick() {
    if (request.current) return;
    const controller = (request.current = new AbortController());
    setPending(true);
    setFailed(false);
    try {
      const data = await oneFrame(controller.signal);
      if (!controller.signal.aborted) setFrame(data);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }
  return (
    <>
      <button
        className={BUTTON + " min-h-control px-2 hover:bg-hover"}
        type="button"
        disabled={pending}
        title="Choose one screen or window to preview a still image. No audio."
        onClick={pick}
      >
        <Monitor className="text-ember" size={17} />
        {pending ? "Choosing screen…" : "Screenshot"}
      </button>
      {failed && (
        <span role="alert" className="text-sm">
          No screen captured. Paste a screenshot instead.
        </span>
      )}
      {frame && (
        <ScreenReview
          captured
          frame={frame}
          model={model}
          attachText={attachText}
          attach={attach}
          close={() => setFrame(undefined)}
        />
      )}
    </>
  );
}
