import { useRef, useState, type ReactNode } from "react";
import { Move, Plus, Minus } from "lucide-react";
import { ICON, ROW } from "../../lib/constants/styles";
import { furnishings, movePoint, refurnish } from "../../lib/utils/buildings";
import type { Network } from "../../lib/utils/maps";

type Props = {
  net: Network;
  floor: number;
  update: (net: Network) => void;
  children: ReactNode;
};
export default function RoomHandles({ net, floor, update, children }: Props) {
  const nodes = net.nodes.flatMap((n, i) =>
    (n.level ?? 0) === floor && !n.secret ? [i] : [],
  );
  const [picked, pick] = useState(nodes[0]);
  const index = nodes.includes(picked) ? picked : nodes[0];
  const room = net.nodes[index];
  const drag = useRef<{
    id: number;
    index: number;
    x: number;
    y: number;
  } | null>(null);
  const [ghost, preview] = useState<{ index: number; x: number; y: number }>();
  const r = room?.radius;
  const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
  function size(radius: number) {
    update({
      ...net,
      nodes: net.nodes.map((n, i) => (i === index ? { ...n, radius } : n)),
    });
  }
  return (
    <>
      <div className="relative overflow-hidden rounded-lg">
        {children}
        {nodes.map((i) => {
          const n = net.nodes[i],
            p = ghost?.index === i ? ghost : n;
          const label = "Move " + n.label;
          return (
            <button
              key={i}
              className={
                ICON +
                " absolute touch-none cursor-move! bg-raised/90 aria-pressed:bg-ember aria-pressed:text-coal"
              }
              style={{
                left: "clamp(18px, " + p.x + "%, 100% - 18px)",
                top: "clamp(18px, " + p.y + "%, 100% - 18px)",
                transform: "translate(-50%, -50%)",
              }}
              title={label + " · Drag or use arrow keys"}
              aria-label={label}
              aria-pressed={i === index}
              onClick={() => pick(i)}
              onPointerDown={(e) => {
                if (drag.current || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = {
                  id: e.pointerId,
                  index: i,
                  x: e.clientX,
                  y: e.clientY,
                };
                pick(i);
              }}
              onPointerMove={(e) => {
                const start = drag.current;
                if (!start || start.id !== e.pointerId || start.index !== i)
                  return;
                const rect =
                  e.currentTarget.parentElement!.getBoundingClientRect();
                preview({
                  index: i,
                  x: clamp(n.x + ((e.clientX - start.x) * 100) / rect.width),
                  y: clamp(n.y + ((e.clientY - start.y) * 100) / rect.height),
                });
              }}
              onPointerUp={(e) => {
                if (drag.current?.id !== e.pointerId) return;
                if (ghost?.index === i && (ghost.x !== n.x || ghost.y !== n.y))
                  update(movePoint(net, i, ghost.x, ghost.y));
                drag.current = null;
                preview(undefined);
              }}
              onLostPointerCapture={() => {
                drag.current = null;
                preview(undefined);
              }}
              onKeyDown={(e) => {
                if (
                  !["ArrowUp", "ArrowLeft", "ArrowRight", "ArrowDown"].includes(
                    e.key,
                  )
                )
                  return;
                e.preventDefault();
                pick(i);
                const step = e.shiftKey ? 5 : 1;
                const x =
                  e.key === "ArrowLeft"
                    ? -step
                    : e.key === "ArrowRight"
                      ? step
                      : 0;
                const y =
                  e.key === "ArrowUp"
                    ? -step
                    : e.key === "ArrowDown"
                      ? step
                      : 0;
                update(movePoint(net, i, clamp(n.x + x), clamp(n.y + y)));
              }}
            >
              <Move size={16} />
            </button>
          );
        })}
      </div>
      {room && (
        <div className="flex items-center flex-wrap gap-1">
          <span className="text-sm break-words">{room.label}</span>
          {r !== undefined && (
            <>
              <button
                className={ICON}
                title="Shrink room"
                aria-label="Shrink room"
                disabled={r <= 3}
                onClick={() => size(Math.max(3, r - 1))}
              >
                <Minus size={16} />
              </button>
              <button
                className={ICON}
                title="Enlarge room"
                aria-label="Enlarge room"
                disabled={r >= 40}
                onClick={() => size(Math.min(40, r + 1))}
              >
                <Plus size={16} />
              </button>
              {room.feature !== "Stairs" && (
                <details className="w-full">
                  <summary
                    className="text-ember cursor-pointer"
                    title="Place furniture scaled to the room"
                  >
                    Furnish room
                  </summary>
                  <div className="grid grid-cols-2">
                    {furnishings.map((style) => (
                      <button
                        key={style}
                        className={ROW + " aria-pressed:text-ember"}
                        aria-pressed={room.furnishing === style}
                        onClick={() => update(refurnish(net, index, style))}
                      >
                        {style}
                      </button>
                    ))}
                  </div>
                </details>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
