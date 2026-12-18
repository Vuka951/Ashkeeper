import type { Attachment } from "../types/chat";
import { invoke } from "@tauri-apps/api/core";
export function ocr(image: string) {
  return invoke<string>("extract_text", { image });
}
function png(canvas: HTMLCanvasElement) {
  return canvas.toDataURL("image/png").split(",")[1];
}
async function picture(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(
      1,
      1400 / Math.max(img.naturalWidth, img.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return png(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function readAttachment(file: File): Promise<Attachment> {
  if (file.size > 20_000_000) throw Error("Choose a file smaller than 20 MB.");
  if (
    /\.(png|jpe?g|webp)$/i.test(file.name) ||
    /^image\/(png|jpeg|webp)$/.test(file.type)
  )
    return { name: file.name, text: "", image: await picture(file) };
  let text = "";
  let scans = 0;
  if (file.name.toLowerCase().endsWith(".pdf")) {
    const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
    pdf.GlobalWorkerOptions.workerSrc = (
      await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")
    ).default;
    const task = pdf.getDocument({
      data: await file.arrayBuffer(),
      useSystemFonts: true,
    });
    try {
      const doc = await task.promise;
      for (let i = 1; i <= Math.min(doc.numPages, 100); i++) {
        const sheet = await doc.getPage(i);
        const items = (await sheet.getTextContent()).items;
        let page = items
          .map((x) => ("str" in x ? x.str : ""))
          .join(" ")
          .trim();
        if (!page && scans < 10) {
          scans++;
          const bounds = sheet.getViewport({ scale: 1 });
          const viewport = sheet.getViewport({
            scale: Math.min(3, 1800 / Math.max(bounds.width, bounds.height)),
          });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          await sheet.render({ canvas, viewport }).promise;
          page = await ocr(png(canvas));
          sheet.cleanup();
        } else if (!page && scans === 10) {
          scans++;
          text += "[Additional scanned pages skipped after 10 OCR pages]\n";
        }
        if (page) text += "[Page " + i + "] " + page + "\n";
      }
    } finally {
      await task.destroy();
    }
  } else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
    } catch {
      throw Error("Choose a searchable PDF or a UTF-8 text or code file.");
    }
  }
  if (!text.trim() || text.includes("\0"))
    throw Error("No readable text found. Try a clearer scan.");
  return { name: file.name, text, asText: scans > 0 };
}
export function excerpt(source: string, question: string) {
  const words = new Set(
    question.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [],
  );
  const chunks = Array.from(
    source.matchAll(/[\s\S]{1,950}/gu),
    ([text], i) => ({
      text,
      i,
      score: [...words].filter((word) => text.toLowerCase().includes(word))
        .length,
    }),
  );
  return chunks
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.text)
    .join("\n");
}
