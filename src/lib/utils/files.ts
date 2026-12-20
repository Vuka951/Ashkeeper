import type { Picture, Attachment } from "../types/chat";
import { invoke } from "@tauri-apps/api/core";
export function ocr(image: string) {
  return invoke<string>("extract_text", { image });
}
function png(canvas: HTMLCanvasElement) {
  return canvas.toDataURL("image/png").split(",")[1];
}
export async function pixels(photo: Picture, chat: string) {
  return photo.png ?? invoke<string>("chat_image", { chat, id: photo.id });
}
export async function imageInputs(photos: Picture[], chat: string) {
  const inputs: string[] = [];
  for (const photo of photos) {
    const data = await pixels(photo, chat);
    if (photos.length === 1) {
      inputs.push(data);
      continue;
    }
    const img = new Image();
    img.src = "data:image/png;base64," + data;
    await img.decode();
    inputs.push(png(resize(img, photos.length === 2 ? 896 : 672)));
  }
  return inputs;
}
function resize(img: HTMLImageElement, limit: number) {
  const scale = Math.min(
    1,
    limit / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}
async function picture(file: File): Promise<Picture> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return {
      name: file.name,
      id: crypto.randomUUID(),
      png: png(resize(img, 1400)),
      thumb: resize(img, 144).toDataURL("image/jpeg", 0.8),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function readAttachment(
  file: File,
  pages?: { page: number; text: string }[],
): Promise<Attachment> {
  if (file.size > 20_000_000) throw Error("Choose a file smaller than 20 MB.");
  if (
    /\.(png|jpe?g|webp)$/i.test(file.name) ||
    /^image\/(png|jpeg|webp)$/.test(file.type)
  )
    return { name: file.name, text: "", images: [await picture(file)] };
  let text = "";
  let scans = 0;
  let coverage;
  if (/\.(docx|xlsx|pptx|odt|epub|html?)$/i.test(file.name)) {
    const parts = await (await import("./documents")).sections(file);
    parts.forEach((value, i) => pages?.push({ page: i + 1, text: value }));
    text = parts.map((v, i) => "[Section " + (i + 1) + "] " + v).join("\n");
    coverage = parts.length + " sections. ";
  } else if (file.name.toLowerCase().endsWith(".pdf")) {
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
      coverage =
        "Checked " +
        Math.min(100, doc.numPages) +
        " of " +
        doc.numPages +
        " pages. ";
      if (pages && doc.numPages > 100)
        throw Error("Split this PDF into files of 100 pages or fewer.");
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
          if (pages)
            throw Error(
              "Split scanned PDFs into groups of ten scanned pages or fewer.",
            );
          scans++;
          text += "[Additional scanned pages skipped after 10 OCR pages]\n";
        }
        if (page) pages?.push({ page: i, text: page });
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
  return {
    name: file.name,
    text,
    coverage:
      (coverage ?? "") +
      (scans > 10 ? "Extra scanned pages skipped after ten. " : "") +
      "This question uses up to four excerpts. Reattach for follow-ups.",
    asText: scans > 0,
  };
}
export function excerpt(source: string, question: string, limit = 4) {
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
    .slice(0, limit)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.text)
    .join("\n");
}

export function attachmentText(file: Attachment, question: string) {
  if (!file.documents) return excerpt(file.text, question);
  return file.documents
    .map(
      (d) =>
        "File: " +
        d.name +
        "\n" +
        excerpt(d.text, question, Math.floor(4 / file.documents!.length)),
    )
    .join("\n\n");
}
