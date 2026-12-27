import ScreenCheck from "./ScreenCheck";
import { useEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { BUTTON } from "../../lib/constants/styles";
import { ocr } from "../../lib/utils/files";
import { screenLines, screenRegion } from "../../lib/utils/screenText";
import { screenLineDiff } from "../../lib/utils/screenLineDiff";
import type { Box } from "../../lib/utils/screenCapture";

export default function ScreenDifferences({
  first,
  second,
  box,
}: {
  first: HTMLCanvasElement;
  second: HTMLCanvasElement;
  box: Box;
}) {
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const scan = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      const before = screenLines(await ocr(screenRegion(first, box)));
      if (!active.current) return;
      const after = screenLines(await ocr(screenRegion(second, box)));
      return { before, after, changes: screenLineDiff(before, after) };
    },
  });
  return (
    <>
      <button
        type="button"
        className={BUTTON + " min-h-control text-ember"}
        disabled={scan.isPending}
        onClick={() => (scan.data ? scan.reset() : scan.mutate())}
      >
        {scan.isPending
          ? "Reading both crops…"
          : scan.data
            ? "Clear text comparison"
            : "Compare recognized lines"}
      </button>
      {scan.error && <p role="alert">{String(scan.error)}</p>}
      {scan.data && (
        <section aria-label="Text comparison">
          <p className="text-muted">
            Differences can reflect recognition errors or moved lines. Check
            each crop before acting.
          </p>
          {scan.data.changes.length ? (
            <ol tabIndex={0} className="max-h-44 overflow-auto select-text">
              {scan.data.changes.map(({ side, text, line }) => (
                <li key={side + line} className="wrap-anywhere">
                  <strong>
                    {side === "first" ? "First" : "Second"} · line {line}
                  </strong>{" "}
                  — {text}
                </li>
              ))}
            </ol>
          ) : (
            <p role="status">No differences in recognized lines.</p>
          )}
          <ScreenCheck first={scan.data.before} second={scan.data.after} />
        </section>
      )}
    </>
  );
}
