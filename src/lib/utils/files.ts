import { codeExcerpt } from "./codeExcerpt";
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
  let bom: boolean | undefined;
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
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf)
        bom = true;
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw Error("Choose a searchable PDF or a UTF-8 text or code file.");
    }
  }
  if (!text.trim() || text.includes("\0"))
    throw Error("No readable text found. Try a clearer scan.");
  return {
    name: file.name,
    text,
    ...(bom ? { bom } : {}),
    coverage:
      (coverage ?? "") +
      (scans > 10 ? "Extra scanned pages skipped after ten. " : "") +
      "This question uses up to four excerpts. Reattach for follow-ups.",
    asText: scans > 0,
  };
}
export function excerpt(source: string, question: string, limit = 4) {
  if (!Number.isInteger(limit) || limit < 1 || !source) return "";
  const normal = question.slice(0, 2000).normalize("NFC").toLowerCase();
  const words = [...new Set(normal.match(/[\p{L}\p{N}_]{3,}/gu))]
    .filter(
      (w) =>
        ![
          "the",
          "and",
          "what",
          "how",
          "for",
          "this",
          "that",
          "with",
          "from",
          "which",
          "where",
          "when",
          "does",
          "about",
          "please",
        ].includes(w),
    )
    .slice(0, 24);
  const phrase = normal.match(/["“]([^"”\n]{2,100})["”]/u)?.[1];
  // Hold at most four candidates, including when a 20 MB file is attached.
  // A small lookahead catches phrases crossing the boundary of a chunk.
  const best: { start: number; end: number; score: number }[] = [];
  limit = Math.min(limit, 4);
  for (let start = 0; start < source.length;) {
    let end = Math.min(source.length, start + 950);
    if (end < source.length) {
      const line = start + source.slice(start, end).lastIndexOf("\n");
      if (line >= start + 650) end = line + 1;
      else if (/[\uD800-\uDBFF]/.test(source[end - 1])) end--;
    }
    const snippet = source
      .slice(start, end + 100)
      .normalize("NFC")
      .toLowerCase();
    let score = phrase && snippet.includes(phrase) ? 50 : 0;
    for (const word of words) if (snippet.includes(word)) score++;
    if (best.length < limit || score > best.at(-1)!.score) {
      best.push({ start, end, score });
      best.sort((a, b) => b.score - a.score);
      if (best.length > limit) best.pop();
    }
    if (!words.length && !phrase && best.length === limit) break;
    start = end;
  }
  best.sort((a, b) => a.start - b.start);
  return best
    .map(({ start, end }, i) => {
      const adjacent = best[i + 1]?.start === end;
      let to = adjacent ? end : Math.min(source.length, end + 100);
      if (to < source.length && /[\uD800-\uDBFF]/.test(source[to - 1])) to--;
      return (
        source.slice(start, to) +
        (adjacent || i === best.length - 1 ? "" : "\n…\n")
      );
    })
    .join("");
}

export function attachmentText(file: Attachment, question: string, count = 4) {
  const pick = (name: string, text: string, limit: number) =>
    codeExcerpt(name, text, question, limit) ?? excerpt(text, question, limit);
  if (!file.documents) return pick(file.name, file.text, count);
  const limit = Math.floor(4 / file.documents.length);
  return file.documents
    .map((d) => "File: " + d.name + "\n" + pick(d.name, d.text, limit))
    .join("\n\n");
}

export function documentSet(
  documents: NonNullable<Attachment["documents"]>,
): Attachment | null {
  if (!documents.length) return null;
  if (documents.length > 4) throw Error("Choose up to four documents.");
  if (documents.length === 1)
    return {
      ...documents[0],
      coverage: "Up to four excerpts. Reattach for follow-ups.",
    };
  // Retain a single copy of each text. Joining up to 80 MB into another
  // string also used to keep removed documents alive in memory.
  return {
    documents,
    name: documents.map((d) => d.name).join(", "),
    text: "",
    coverage:
      documents.length +
      " documents · excerpts from each. Reattach for follow-ups.",
  };
}
