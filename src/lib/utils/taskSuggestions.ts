import { speechLines } from "./speech";
import { taskKey, titleLimit } from "./projectTasks";

// Nothing in the model's output is an instruction to save or execute.
// Accept only plain list items, omitting completed work and fenced samples.
export function taskSuggestions(reply: string) {
  const readLine = speechLines();
  const suggestions: string[] = [];
  const seen = new Set<string>();
  const lines = reply.slice(0, 32000).split(/\r?\n/);
  if (reply.length > 32000) lines.pop(); // Never suggest a cut-off title.
  for (const line of lines) {
    const match = /^ {0,3}(?:[-+*•]|\d{1,4}[.)])\s+(.+)$/.exec(readLine(line));
    if (!match || /^\[[xX]\]/.test(match[1])) continue;
    const title = match[1]
      .replace(/^\[ \]\s*/, "")
      .replace(/\*\*/g, "")
      .trim();
    const key = taskKey(title);
    if (
      !title ||
      title.length > titleLimit ||
      /[\u0000-\u001f\u007f]/.test(title) ||
      seen.has(key)
    )
      continue;
    suggestions.push(title);
    seen.add(key);
    if (suggestions.length === 24) break;
  }
  return suggestions;
}
