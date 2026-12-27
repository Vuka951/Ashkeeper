export type TaskCommand = { kind: "add"; title: string };

// Match only a direct, single-line request from the composer. Titles are
// opaque text, even when they contain other commands or tool names.
export function taskCommand(text: string): TaskCommand | undefined {
  if (text.length > 512 || /[\n\r]/.test(text)) return;
  const q = text
    .trim()
    .replace(/^(?:(?:can|could|would) you )?(?:please )?/i, "");
  const add =
    /^(?:\/task\b|(?:add|create) (?:a |a new )?(?:project )?task\b)(?:\s*:\s*|\s+|$)(.*)$/i.exec(
      q,
    );
  if (add && !(/^list\b/i.test(add[1]) && !q.startsWith("/")))
    return { kind: "add", title: add[1].trim() };
}
