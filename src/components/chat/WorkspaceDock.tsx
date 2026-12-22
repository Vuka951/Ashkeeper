import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
  type KeyboardEvent,
} from "react";
import {
  GripHorizontal,
  PanelRight,
  PanelsTopLeft,
  Scaling,
} from "lucide-react";
import { ICON } from "../../lib/constants/styles";
import { fitPanel, shiftPanel, type Box } from "../../lib/utils/panelBounds";
import { InlineSheet } from "../shared/Sheet";

const storage = "workspace.floating";
function initialBounds() {
  const width = Math.min(700, Math.round(innerWidth * 0.48));
  return fitPanel(
    {
      width,
      height: innerHeight * 0.79,
      left: innerWidth - width - 24,
      top: 46,
    },
    innerWidth,
    innerHeight,
  );
}
export default function WorkspaceDock({ children }: { children: ReactNode }) {
  const [wide, resize] = useState(innerWidth >= 1024);
  const [floating, float] = useState(
    () => localStorage.getItem(storage) === "yes",
  );
  const [box, set] = useState(initialBounds);
  const drag = useRef<{ box: Box; x: number; y: number; id: number } | null>(
    null,
  );
  useEffect(() => {
    const update = () => {
      resize(innerWidth >= 1024);
      set((current) => fitPanel(current, innerWidth, innerHeight));
    };
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const inline = wide && localStorage.getItem("creation.mode") !== "Manual";
  function handle(stretch: boolean) {
    const tip = (stretch ? "Resize" : "Move") + " workspace";
    return {
      title: tip + " · Drag or use arrow keys",
      "aria-label": tip,
      onKeyDown: (e: KeyboardEvent) => {
        if (
          !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)
        )
          return;
        e.preventDefault();
        const step = e.shiftKey ? 48 : 12;
        const x =
          e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const y =
          e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        set((current) =>
          shiftPanel(current, stretch, x, y, innerWidth, innerHeight),
        );
      },
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0 || drag.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, box };
      },
      onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
        const start = drag.current;
        if (
          !start ||
          start.id !== e.pointerId ||
          !e.currentTarget.hasPointerCapture(e.pointerId)
        )
          return;
        set(
          shiftPanel(
            start.box,
            stretch,
            e.clientX - start.x,
            e.clientY - start.y,
            innerWidth,
            innerHeight,
          ),
        );
      },
      onLostPointerCapture: () => {
        drag.current = null;
      },
    };
  }
  return (
    <div
      style={inline && floating ? box : undefined}
      className={
        !inline
          ? "contents"
          : floating
            ? "fixed z-20 flex flex-col rounded-xl border border-edge bg-raised shadow-xl"
            : "flex w-[47vw] shrink-0 max-w-3xl flex-col border-l border-line bg-raised"
      }
    >
      {inline && (
        <div className="flex items-center justify-end gap-1 px-2">
          {floating && (
            <button
              {...handle(false)}
              className={ICON + " flex-1 touch-none cursor-move!"}
            >
              <GripHorizontal size={19} />
            </button>
          )}
          <button
            className={ICON}
            title={floating ? "Dock beside chat" : "Float workspace over chat"}
            aria-label={floating ? "Dock workspace" : "Float workspace"}
            onClick={() => {
              localStorage.setItem(storage, floating ? "no" : "yes");
              float(!floating);
            }}
          >
            {floating ? <PanelRight size={17} /> : <PanelsTopLeft size={17} />}
          </button>
        </div>
      )}
      <div
        className={
          inline ? "min-h-0 flex-1 overflow-auto px-5 pb-5" : "contents"
        }
      >
        <InlineSheet.Provider value={inline}>{children}</InlineSheet.Provider>
      </div>
      {inline && floating && (
        <button
          {...handle(true)}
          className={
            ICON +
            " absolute bottom-0 right-0 touch-none bg-raised cursor-nwse-resize!"
          }
        >
          <Scaling size={17} />
        </button>
      )}
    </div>
  );
}
