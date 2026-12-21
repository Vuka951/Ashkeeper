import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { bookOptions } from "../../lib/queries/projects";
import type { Passage } from "../../lib/queries/library";
import { BUTTON } from "../../lib/constants/styles";

export default function Original({
  hit,
  book,
}: {
  hit: Passage;
  book: number;
}) {
  const digest = useQuery(bookOptions).data?.books.find(
    (b) => b.id === book,
  )?.digest;
  const [file, set] = useState<File>(),
    [error, fail] = useState("");
  const picker = useRef<HTMLInputElement>(null),
    view = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!file || !hit.page || !view.current) return;
    const page = hit.page,
      canvas = view.current;
    let active = true;
    async function render(source: File) {
      if (source.size > 20000000)
        throw Error("Choose the original PDF under 20 MB.");
      const data = await source.arrayBuffer();
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
      if (digest ? hash !== digest : source.name !== hit.name.split("/").pop())
        throw Error("This file does not match the indexed PDF.");
      const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
      pdf.GlobalWorkerOptions.workerSrc = (
        await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")
      ).default;
      const task = pdf.getDocument({ data, useSystemFonts: true });
      try {
        const sheet = await (await task.promise).getPage(page);
        const bounds = sheet.getViewport({ scale: 1 });
        const scale = Math.min(2, 1800 / Math.max(bounds.width, bounds.height));
        const viewport = sheet.getViewport({ scale });
        const buffer = document.createElement("canvas");
        buffer.width = Math.ceil(viewport.width);
        buffer.height = Math.ceil(viewport.height);
        await sheet.render({ canvas: buffer, viewport }).promise;
        const ctx = buffer.getContext("2d")!;
        ctx.fillStyle = "rgba(255,174,0,.33)";
        const chunks = (await sheet.getTextContent()).items.filter(
          (item) => "str" in item,
        );
        const text = chunks.map((item) => item.str).join(" ");
        const start = text.indexOf(hit.text.trim());
        let pos = 0;
        for (const item of chunks) {
          if (
            start >= 0 &&
            pos + item.str.length > start &&
            pos < start + hit.text.trim().length
          ) {
            const [x, y] = viewport.convertToViewportPoint(
              item.transform[4],
              item.transform[5],
            );
            ctx.fillRect(
              x,
              y - item.height * scale,
              item.width * scale,
              item.height * scale * 1.2,
            );
          }
          pos += item.str.length + 1;
        }
        if (active) {
          canvas.width = buffer.width;
          canvas.height = buffer.height;
          canvas.getContext("2d")!.drawImage(buffer, 0, 0);
        }
      } finally {
        await task.destroy();
      }
    }
    fail("");
    canvas.width = 0;
    void render(file).catch((e) => {
      if (active) fail(String(e));
    });
    return () => {
      active = false;
    };
  }, [file, hit, digest]);
  return (
    <div className="mb-3">
      <input
        hidden
        ref={picker}
        type="file"
        accept=".pdf"
        aria-label="Original PDF"
        onChange={(e) => set(e.target.files?.[0])}
      />
      <button
        className={BUTTON + " text-ember"}
        onClick={() => picker.current?.click()}
      >
        Choose original PDF · page {hit.page}
      </button>
      {file && (
        <>
          <p className="text-caption text-muted">
            Highlights require an exact selectable text match.
          </p>
          <canvas ref={view} className="w-full" aria-label="Original page" />
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
