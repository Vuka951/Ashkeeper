import { editFrame, type Box } from "./screenCapture";

// Re-encode just the selected pixels. The displayed outline and any areas
// outside the crop must never reach the recognizer.
export function screenRegion(image: HTMLCanvasElement, box?: Box) {
  if (
    box &&
    (![box.left, box.top, box.w, box.h].every(Number.isSafeInteger) ||
      box.left < 0 ||
      box.top < 0 ||
      box.w < 1 ||
      box.h < 1 ||
      box.left + box.w > image.width ||
      box.top + box.h > image.height)
  )
    throw Error("Select an area inside the image.");
  const region = box ? editFrame(image, box, "crop") : image;
  const png = region.toDataURL("image/png").split(",")[1];
  if (!png) throw Error("Choose a smaller area.");
  return png;
}

export function screenLines(raw: string) {
  const text = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, "")
    .trim();
  if (!text) throw Error("No readable text. Try a larger selection.");
  if (text.length > 8000)
    throw Error("Select a smaller area to review up to 8,000 characters.");
  const lines = text
    .split(/[\n\u2028\u2029]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (lines.length > 120) throw Error("Select up to 120 lines at a time.");
  return lines;
}

// A hint for manual review, never a promise that a screenshot is safe.
export function privateLine(text: string) {
  return /\b(?:password|passcode|secret|one[- ]time|verification code|bearer|token|api[-_ ]?key|private key|pin)\b|@|(?:\d[ -]?){6,}/i.test(
    text,
  );
}

export function chosenLines(lines: string[], selected: ReadonlySet<number>) {
  return lines.filter((_, index) => selected.has(index)).join("\n");
}
