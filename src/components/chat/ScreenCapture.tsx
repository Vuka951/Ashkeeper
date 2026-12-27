import { useEffect, useRef, useState } from "react";
import { Monitor } from "lucide-react";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import { oneFrame, screenPicture } from "../../lib/utils/screenCapture";
import type { Picture } from "../../lib/types/chat";
import Sheet from "../shared/Sheet";

export default function ScreenCapture({
  attach,
}: {
  attach: (p: Picture) => void;
}) {
  const request = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [frame, setFrame] = useState<HTMLCanvasElement>();
  const [failed, setFailed] = useState(false);
  useEffect(() => () => request.current?.abort(), []);
  if (typeof navigator.mediaDevices?.getDisplayMedia !== "function")
    return null;
  async function pick() {
    if (request.current) return;
    const controller = (request.current = new AbortController());
    setPending(true);
    setFailed(false);
    try {
      const data = await oneFrame(controller.signal);
      if (!controller.signal.aborted) setFrame(data);
    } catch (error) {
      if (
        !controller.signal.aborted &&
        !(error instanceof DOMException && error.name === "NotAllowedError")
      )
        setFailed(true);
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
          Capture unavailable. Paste a screenshot instead.
        </span>
      )}
      {frame && (
        <Sheet
          wide
          title="Review screenshot"
          description="Capture stopped. Check for private details before attaching this still image to your draft."
          close={() => setFrame(undefined)}
        >
          <img
            className="max-h-[52dvh] mx-auto object-contain"
            src={frame.toDataURL()}
            alt="Screenshot preview"
          />
          <div className="flex flex-wrap justify-end gap-3 mt-3">
            <button
              type="button"
              className={BUTTON + " min-h-control"}
              onClick={() => setFrame(undefined)}
            >
              Discard
            </button>
            <button
              type="button"
              className={ACTION}
              onClick={() => attach(screenPicture(frame))}
            >
              Attach screenshot
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
