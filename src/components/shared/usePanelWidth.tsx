import { useLayoutEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";

const key = "tools.width";
const minimum = 420;
const chatMinimum = 440;

export function usePanelWidth(enabled: boolean) {
  const panel = useRef<HTMLElement>(null);
  const [available, setAvailable] = useState(0);
  const [preferred, prefer] = useState(
    () => Number(localStorage.getItem(key)) || 0,
  );
  const drag = useRef<{
    id: number;
    start: number;
    width: number;
    previous: number;
  } | null>(null);
  useLayoutEffect(() => {
    const sync = () => prefer(Number(localStorage.getItem(key)) || 0);
    window.addEventListener("tools-width", sync);
    return () => window.removeEventListener("tools-width", sync);
  }, []);
  useLayoutEffect(() => {
    const node = panel.current;
    const chat = node?.parentElement?.querySelector<HTMLElement>(
      ":scope > main:not(.hidden)",
    );
    if (!enabled || !node || !chat) return;
    // The left sidebar can change size without a window resize.
    const measure = () =>
      setAvailable(
        Math.round(
          node.getBoundingClientRect().width +
            chat.getBoundingClientRect().width,
        ),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(chat);
    return () => observer.disconnect();
  }, [enabled]);
  const maximum = Math.min(1040, available - chatMinimum);
  if (maximum < minimum) return { panel };
  const fit = (n: number) =>
    Math.round(Math.max(minimum, Math.min(maximum, n)));
  const width = fit(preferred || Math.min(576, available * 0.5));
  function save(n: number) {
    const value = fit(n);
    prefer(value);
    localStorage.setItem(key, String(value));
  }
  function reset() {
    prefer(0);
    localStorage.removeItem(key);
  }
  const divider = (
    <div className="relative w-0 shrink-0">
      <div
        role="separator"
        aria-label="Resize tools panel"
        aria-orientation="vertical"
        tabIndex={0}
        aria-valuemin={minimum}
        aria-valuemax={maximum}
        aria-valuenow={width}
        aria-valuetext={width + " pixels"}
        title="Drag or use arrow keys to resize. Double-click to reset."
        className="group absolute inset-y-0 -left-1.5 z-20 flex w-3 cursor-col-resize touch-none select-none items-center justify-center hover:bg-ember/15 focus-visible:outline-2 focus-visible:outline-ember"
        onDoubleClick={reset}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            id: e.pointerId,
            start: e.clientX,
            width,
            previous: preferred,
          };
        }}
        onPointerMove={(e) => {
          const item = drag.current;
          if (item?.id === e.pointerId)
            prefer(fit(item.width + item.start - e.clientX));
        }}
        onPointerUp={(e) => {
          const item = drag.current;
          if (item?.id !== e.pointerId) return;
          drag.current = null;
          if (item.start !== e.clientX)
            save(item.width + item.start - e.clientX);
          else prefer(item.previous);
        }}
        onLostPointerCapture={(e) => {
          if (drag.current?.id === e.pointerId) {
            prefer(drag.current.previous);
            drag.current = null;
          }
        }}
        onKeyDown={(e) => {
          const delta = e.shiftKey ? 64 : 16;
          switch (e.key) {
            case "ArrowLeft":
              save(width + delta);
              break;
            case "ArrowRight":
              save(width - delta);
              break;
            case "Home":
              save(minimum);
              break;
            case "End":
              save(maximum);
              break;
            case "Enter":
              reset();
              break;
            default:
              return;
          }
          e.preventDefault();
        }}
      >
        <span className="flex h-12 items-center rounded-full border border-line bg-sidebar text-muted group-hover:text-ember">
          <GripVertical size={12} />
        </span>
      </div>
    </div>
  );
  return { panel, width, divider };
}
