import type { Message, Picture } from "../types/chat";

// Look across the transcript window boundary without loading any full images.
// Only compare generated results, never a private file uploaded for context.
export function picturePairs(messages: Message[], start: number, end: number) {
  const prior: (Picture | undefined)[] = [];
  let needsFirst: number | undefined;
  let previous: Picture | undefined;
  for (let i = start; i < end; i++) {
    const m = messages[i];
    if (m.media?.kind !== "image" || !m.images?.[0]) continue;
    if (!previous) needsFirst = i - start;
    prior[i - start] = previous;
    previous = m.images[0];
  }
  if (needsFirst !== undefined)
    for (let i = start - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.media?.kind === "image" && m.images?.[0]) {
        prior[needsFirst] = m.images[0];
        break;
      }
    }
  return prior;
}
