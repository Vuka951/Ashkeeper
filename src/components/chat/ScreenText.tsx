import ScreenCheck from "./ScreenCheck";
import ScreenTable from "./ScreenTable";
import ScreenExport from "./ScreenExport";
import ScreenAdvice from "./ScreenAdvice";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { BUTTON, ROW } from "../../lib/constants/styles";
import { ocr } from "../../lib/utils/files";
import {
  chosenLines,
  privateLine,
  screenRegion,
  screenLines,
} from "../../lib/utils/screenText";
import type { Box } from "../../lib/utils/screenCapture";

export default function ScreenText({
  image,
  box,
  attachText,
  model,
}: {
  image: HTMLCanvasElement;
  box?: Box;
  model?: string;
  attachText: (text: string) => void;
}) {
  const [notice, report] = useState("");
  const scan = useMutation({
    gcTime: 0,
    mutationFn: async () => screenLines(await ocr(screenRegion(image, box))),
  });
  const button = BUTTON + " min-h-control text-ember";
  const [selected, choose] = useState(new Set<number>());
  const text = chosenLines(scan.data ?? [], selected);
  async function copy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      report("Text copied.");
    } catch {
      report("Select the text and use the system copy shortcut.");
    }
  }
  return (
    <section aria-label="Screen text" className="mt-1 text-sm">
      {!scan.data && (
        <button
          type="button"
          className={button}
          disabled={scan.isPending}
          onClick={() => scan.mutate()}
        >
          {scan.isPending
            ? "Reading locally…"
            : box
              ? "Read selection"
              : "Read screen text"}
        </button>
      )}
      {scan.error && <p role="alert">{String(scan.error)}</p>}
      {scan.data && (
        <>
          <p className="text-muted">
            Choose lines to keep. Check for private details, even on unmarked
            lines.
          </p>
          <div className="max-h-40 overflow-auto">
            {scan.data.map((line, i) => (
              <button
                type="button"
                key={i}
                className={
                  ROW + " text-left hover:bg-hover aria-pressed:bg-hover"
                }
                aria-pressed={selected.has(i)}
                onClick={() => {
                  const next = new Set(selected);
                  if (!next.delete(i)) next.add(i);
                  choose(next);
                  report("");
                }}
              >
                <span aria-hidden>{selected.has(i) ? "✓" : "○"}</span>
                <span className="wrap-anywhere">{line}</span>
                {privateLine(line) && (
                  <span className="ml-auto text-ember text-caption">
                    Check privacy
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-3 items-center">
            <button
              type="button"
              className={button}
              onClick={() => {
                choose(
                  new Set(
                    scan.data?.flatMap((line, i) =>
                      privateLine(line) ? [] : [i],
                    ),
                  ),
                );
                report("");
              }}
            >
              Select unmarked
            </button>
            <button
              type="button"
              className={button}
              disabled={!text}
              onClick={() => attachText(text)}
            >
              Attach text only · {selected.size}
            </button>
            <button
              type="button"
              className={button}
              disabled={!text}
              onClick={copy}
            >
              Copy recognized text
            </button>
            <button
              type="button"
              className={button}
              onClick={() => {
                choose(new Set());
                scan.reset();
                report("");
              }}
            >
              Clear reading
            </button>
            {notice && <span role="status">{notice}</span>}
          </div>
          <ScreenCheck second={scan.data} />
          {text && (
            <ScreenExport key={JSON.stringify([...selected])} text={text} />
          )}
          {selected.size > 1 && (
            <ScreenTable
              attach={attachText}
              key={"table-" + JSON.stringify([...selected])}
              text={text}
            />
          )}
          {model && selected.size !== 1 && (
            <p className="text-muted">
              Select one line for a local explanation.
            </p>
          )}
          {selected.size === 1 && model && (
            <ScreenAdvice
              key={JSON.stringify([model, ...selected])}
              model={model}
              text={text}
            />
          )}
        </>
      )}
    </section>
  );
}
