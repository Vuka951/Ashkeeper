import type { Attachment } from "../types/chat";

// Conservative reminders for literals in selected sources. Report locations
// only. A silent result cannot establish that a file is safe to share.
export function privateLocations(input: Attachment) {
  const hints: string[] = [];
  for (const doc of input.documents ?? [input]) {
    const lines = doc.text.split("\n", 12001);
    for (let i = 0; i < lines.length; i++) {
      if (
        /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|\b(?:api[_-]?key|password|access[_-]?token|client[_-]?secret)["']?\s*[:=]\s*["'`][^"'\s`]{4,}|\bauthorization["']?\s*[:=]\s*["']?bearer\s+\S+/i.test(
          lines[i],
        )
      ) {
        hints.push(doc.name + " · line " + (i + 1));
        if (hints.length === 5) return hints;
      }
    }
  }
  return hints;
}
