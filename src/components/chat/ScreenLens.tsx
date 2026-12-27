import { useLayoutEffect, useRef, useState } from "react";
import type { Box } from "../../lib/utils/screenCapture";
import { BUTTON } from "../../lib/constants/styles";

export default function ScreenLens({
  image,
  box,
}: {
  image: HTMLCanvasElement;
  box: Box;
}) {
  const view = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(0);
  useLayoutEffect(() => {
    const canvas = view.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, box.w, box.h);
    ctx.drawImage(image, box.left, box.top, box.w, box.h, 0, 0, box.w, box.h);
  }, [image, box, zoom]);
  const button = BUTTON + " min-h-control text-ember";
  return (
    <>
      <button
        className={button}
        type="button"
        aria-expanded={zoom > 0}
        onClick={() => setZoom(zoom ? 0 : 2)}
      >
        {zoom ? "Close magnifier" : "Magnify selection"}
      </button>
      {!!zoom && (
        <section aria-label="Magnified selection" className="w-full text-sm">
          <div className="flex items-center flex-wrap gap-x-3">
            {[1, 2, 4].map((n) => (
              <button
                type="button"
                key={n}
                className={button + " aria-pressed:underline"}
                aria-pressed={zoom === n}
                onClick={() => setZoom(n)}
              >
                {n * 100}%
              </button>
            ))}
            <span className="text-muted">
              Scroll to inspect the selected pixels. The image stays unchanged.
            </span>
          </div>
          <div
            tabIndex={0}
            role="region"
            aria-label="Scroll magnified pixels"
            className="max-h-[35dvh] overflow-auto focus-visible:outline-2 focus-visible:outline-ember"
          >
            <canvas
              aria-label={"Selected area at " + zoom * 100 + "%"}
              ref={view}
              width={box.w}
              height={box.h}
              className="max-w-none [image-rendering:pixelated]"
              style={{ width: box.w * zoom, height: box.h * zoom }}
            />
          </div>
        </section>
      )}
    </>
  );
}
