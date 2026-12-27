import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { BUTTON } from "../../lib/constants/styles";
import { ocr } from "../../lib/utils/files";
import { screenRegion, screenLines } from "../../lib/utils/screenText";
import type { Box } from "../../lib/utils/screenCapture";

export default function ScreenText({
  image,
  box,
}: {
  image: HTMLCanvasElement;
  box?: Box;
}) {
  const [notice, report] = useState("");
  const scan = useMutation({
    gcTime: 0,
    mutationFn: async () => screenLines(await ocr(screenRegion(image, box))),
  });
  const button = BUTTON + " min-h-control text-ember";
  const text = scan.data?.join("\n");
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
      {!text && (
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
      {text && (
        <>
          <p className="text-muted">
            Check the recognized text before copying it.
          </p>
          <p className="max-h-40 overflow-auto whitespace-pre-wrap wrap-anywhere select-text">
            {text}
          </p>
          <div className="flex flex-wrap gap-x-3 items-center">
            <button type="button" className={button} onClick={copy}>
              Copy recognized text
            </button>
            <button
              type="button"
              className={button}
              onClick={() => {
                scan.reset();
                report("");
              }}
            >
              Clear reading
            </button>
            {notice && <span role="status">{notice}</span>}
          </div>
        </>
      )}
    </section>
  );
}
