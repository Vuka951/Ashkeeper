import type { Attachment } from "../types/chat";
export async function readAttachment(file: File): Promise<Attachment> {
  if (file.size > 20_000_000) throw Error("Choose a file smaller than 20 MB.");
  let text = "";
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
        const items = (await (await doc.getPage(i)).getTextContent()).items;
        const page = items
          .map((x) => ("str" in x ? x.str : ""))
          .join(" ")
          .trim();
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
    throw Error("No readable text found. Scanned PDFs need OCR first.");
  return { name: file.name, text };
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
