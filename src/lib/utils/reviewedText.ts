import type { Attachment } from "../types/chat";

// An OCR excerpt is independent of the attachment. In particular no stale
// image IDs, Canvas prompts or original filenames should travel with it.
export function reviewedText(
  text: string,
  start: number,
  end: number,
): Attachment {
  const value = start === end ? text : text.slice(start, end);
  if (!value.trim()) throw Error("Select readable text first.");
  return { name: "Reviewed text.txt", text: value, asText: true };
}
