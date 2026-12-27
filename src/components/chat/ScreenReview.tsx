import ScreenFollowup from "./ScreenFollowup";
import ScreenPair from "./ScreenPair";
import type { ScreenChange } from "../../lib/utils/screenChanges";
import ChangedRegions from "./ChangedRegions";
import { checkBlackout } from "../../lib/utils/redaction";
import ScreenLens from "./ScreenLens";
import WindowReview from "./WindowReview";
import ScreenText from "./ScreenText";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import {
  screenPicture,
  screenBox,
  editFrame,
  type Box,
} from "../../lib/utils/screenCapture";
import type { Picture } from "../../lib/types/chat";
import Sheet from "../shared/Sheet";

export default function ScreenReview({
  frame,
  attach,
  attachText,
  model,
  close,
  captured = false,
  change,
}: {
  frame: HTMLCanvasElement;
  model?: string;
  attachText: (text: string) => void;
  attach: (picture: Picture) => void;
  close: () => void;
  captured?: boolean;
  change?: ScreenChange;
}) {
  const [image, show] = useState(frame);
  const [undo, remember] = useState<HTMLCanvasElement>();
  const [checked, verify] = useState(false);
  const [failure, fail] = useState(false);
  const [revision, advance] = useState(0);
  const [box, select] = useState<Box | undefined>(change?.box);
  const { width, height } = image;
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0);
    if (box) {
      ctx.fillStyle = "rgba(255,154,22,.35)";
      ctx.fillRect(box.left, box.top, box.w, box.h);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = Math.max(1, width / 500);
      ctx.strokeRect(box.left, box.top, box.w, box.h);
    }
  }, [canvas, image, width, height, box]);
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * width) / rect.width,
      y = ((e.clientY - rect.top) * height) / rect.height;
    if (e.type === "pointerdown" && e.button === 0 && !drag.current) {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, x, y };
    }
    const start = drag.current;
    if (start?.id === e.pointerId)
      select(screenBox(width, height, start.x, start.y, x, y));
  }
  function blackout(area: Box) {
    try {
      const next = editFrame(image, area, "redact");
      if (checkBlackout(next.getContext("2d")!, area)) {
        apply(next);
        verify(true);
        return;
      }
    } catch {
      /* Leave the selection in place if readback fails. */
    }
    fail(true);
  }
  function apply(next: HTMLCanvasElement, saveUndo = true) {
    fail(false);
    verify(false);
    remember(saveUndo ? image : undefined);
    advance((n) => n + 1);
    show(next);
    select(undefined);
    drag.current = null;
    canvas?.focus();
  }
  const button = BUTTON + " min-h-control text-ember";
  return (
    <Sheet
      wide
      title={captured ? "Review screenshot" : "Review image"}
      description={
        (captured ? "Capture stopped. " : "") +
        "Select private details before attaching. Drag or use arrow keys to move a box and Shift + arrows to resize. Hold Alt for one pixel at a time."
      }
      close={close}
    >
      {change && image === frame && (
        <p className="text-sm text-muted mb-2">
          {change.count.toLocaleString()} pixels changed in the second image.
          The suggested box can include unchanged areas. An edited copy replaces
          both attachments in this draft.
        </p>
      )}
      {change && image === frame && (
        <ChangedRegions change={change} box={box} select={select} />
      )}
      <canvas
        className="block mx-auto max-w-full max-h-[45dvh] touch-none cursor-crosshair focus-visible:outline-2 focus-visible:outline-ember"
        aria-label="Select image area"
        tabIndex={0}
        width={width}
        height={height}
        ref={setCanvas}
        onPointerDown={point}
        onPointerMove={point}
        onPointerUp={point}
        onLostPointerCapture={(e) => {
          if (drag.current?.id === e.pointerId) drag.current = null;
        }}
        onKeyDown={(e) => {
          if (!e.key.startsWith("Arrow")) return;
          e.preventDefault();
          const dx =
            e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          const dy = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
          const step = e.altKey ? 1 : 10;
          const { left, top, w, h } = box ?? {
            left: 0,
            top: 0,
            w: Math.ceil(width / 3),
            h: Math.ceil(height / 3),
          };
          select(
            e.shiftKey
              ? {
                  left,
                  top,
                  w: Math.max(1, Math.min(width - left, w + dx * step)),
                  h: Math.max(1, Math.min(height - top, h + dy * step)),
                }
              : {
                  left: Math.max(0, Math.min(width - w, left + dx * step)),
                  top: Math.max(0, Math.min(height - h, top + dy * step)),
                  w,
                  h,
                },
          );
        }}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3">
        {box ? (
          <>
            <span className="text-sm text-muted" role="status">
              {box.w} × {box.h} · x {box.left}, y {box.top}
            </span>
            <button
              type="button"
              className={button}
              onClick={() => blackout(box)}
            >
              Black out
            </button>
            <button
              type="button"
              className={button}
              onClick={() => apply(editFrame(image, box, "crop"))}
            >
              Crop
            </button>
            <button
              type="button"
              className={button}
              onClick={() => {
                select(undefined);
                canvas?.focus();
              }}
            >
              Clear selection
            </button>
            <ScreenLens image={image} box={box} />
          </>
        ) : (
          <>
            {undo && (
              <button
                type="button"
                className={button}
                onClick={() => apply(undo, false)}
              >
                Undo last edit
              </button>
            )}
            {image !== frame && undo !== frame && (
              <button
                type="button"
                className={button}
                onClick={() => apply(frame, false)}
              >
                Reset edits
              </button>
            )}
            <button
              type="button"
              className={BUTTON + " ml-auto min-h-control"}
              onClick={close}
            >
              Discard
            </button>
            <button
              type="button"
              className={ACTION}
              onClick={() => attach(screenPicture(image))}
            >
              {captured ? "Attach screenshot" : "Use edited copy"}
            </button>
          </>
        )}
      </div>
      {checked && !box && (
        <p role="status" className="text-sm">
          Selected pixels verified opaque black. Review the edges before
          sharing.
        </p>
      )}
      {failure && (
        <p role="alert">Could not verify the blackout. No edit applied.</p>
      )}
      {change && image === frame && box && (
        <ScreenPair
          key={JSON.stringify(box)}
          first={change.first}
          second={frame}
          box={box}
        />
      )}
      {!change && image === frame && box && (
        <ScreenFollowup key={JSON.stringify(box)} image={frame} box={box} />
      )}
      <ScreenText
        model={model}
        attachText={attachText}
        key={revision + "-" + JSON.stringify(box)}
        image={image}
        box={box}
      />
      <WindowReview />
    </Sheet>
  );
}
