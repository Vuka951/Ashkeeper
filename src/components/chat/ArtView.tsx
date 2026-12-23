import { Maximize, Scan, X, ZoomIn, ZoomOut } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ICON } from "../../lib/constants/styles";

// Mount only on request. The map uses the same player-only view as the chat.
export default function ArtView({
  kind,
  children,
}: {
  kind: "image" | "map";
  children: ReactNode;
}) {
  const [open, show] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const name = "View " + kind + " fullscreen";
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={ICON}
        title={name}
        aria-label={name}
        aria-haspopup="dialog"
        onClick={() => show(true)}
      >
        <Maximize size={17} />
      </button>
      {open && (
        <Viewer
          label={"Fullscreen " + kind}
          close={() => {
            show(false);
            trigger.current?.focus({ preventScroll: true });
          }}
        >
          {children}
        </Viewer>
      )}
    </>
  );
}

function Viewer({
  children,
  close,
  label,
}: {
  children: ReactNode;
  close: () => void;
  label: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const origin = useRef({ x: 0.5, y: 0.5 });
  const drag = useRef<{ x: number; y: number } | undefined>(undefined);
  const [zoom, setZoom] = useState(1);
  function scale(next: number) {
    const view = area.current!;
    view.focus({ preventScroll: true });
    origin.current = {
      x: (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth,
      y: (view.scrollTop + view.clientHeight / 2) / view.scrollHeight,
    };
    setZoom(Math.min(4, Math.max(1, next)));
  }
  useLayoutEffect(() => {
    const main = modal.current!.closest("main");
    modal.current!.showModal();
    area.current!.focus();
    main?.setAttribute("data-inspecting", "");
    return () => main?.removeAttribute("data-inspecting");
  }, []);
  useLayoutEffect(() => {
    // Keep the part being examined centred across changes in magnification.
    const view = area.current!;
    view.scrollLeft =
      view.scrollWidth * origin.current.x - view.clientWidth / 2;
    view.scrollTop =
      view.scrollHeight * origin.current.y - view.clientHeight / 2;
  }, [zoom]);
  return (
    <dialog
      className="art-view bg-sidebar text-ink"
      ref={modal}
      aria-label={label}
      onClose={close}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === "+" || e.key === "=") scale(zoom + 0.5);
        else if (e.key === "-") scale(zoom - 0.5);
        else if (e.key === "0") scale(1);
      }}
    >
      <div className="flex items-center justify-center gap-2 p-2">
        <button
          type="button"
          className={ICON}
          aria-label="Zoom out"
          title="Zoom out (−)"
          disabled={zoom === 1}
          onClick={() => scale(zoom - 0.5)}
        >
          <ZoomOut size={18} />
        </button>
        <span
          className="text-center text-sm tabular-nums w-14"
          aria-live="polite"
        >
          {zoom * 100}%
        </span>
        <button
          type="button"
          className={ICON}
          aria-label="Zoom in"
          title="Zoom in (+)"
          disabled={zoom === 4}
          onClick={() => scale(zoom + 0.5)}
        >
          <ZoomIn size={18} />
        </button>
        <button
          type="button"
          className={ICON}
          aria-label="Fit to window"
          title="Fit to window (0)"
          onClick={() => scale(1)}
        >
          <Scan size={18} />
        </button>
        <button
          type="button"
          className={ICON}
          aria-label="Close fullscreen"
          title="Close fullscreen (Esc)"
          onClick={() => modal.current?.close()}
        >
          <X size={18} />
        </button>
      </div>
      <div
        ref={area}
        tabIndex={0}
        role="region"
        aria-label="Artwork. Zoom with plus or minus. Scroll with arrow keys."
        className="min-h-0 flex-1 overflow-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ember"
        data-zoomed={zoom > 1}
        onPointerDown={(e) => {
          if (
            zoom === 1 ||
            e.button !== 0 ||
            !e.isPrimary ||
            e.pointerType === "touch"
          )
            return;
          const view = e.currentTarget;
          view.setPointerCapture(e.pointerId);
          drag.current = {
            x: view.scrollLeft + e.clientX,
            y: view.scrollTop + e.clientY,
          };
        }}
        onLostPointerCapture={() => {
          drag.current = undefined;
        }}
        onPointerMove={(e) => {
          if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId))
            return;
          e.currentTarget.scrollLeft = drag.current.x - e.clientX;
          e.currentTarget.scrollTop = drag.current.y - e.clientY;
        }}
      >
        <div style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}>
          {children}
        </div>
      </div>
    </dialog>
  );
}
