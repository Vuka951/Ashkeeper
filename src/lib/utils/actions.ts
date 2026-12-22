export type ChatAction = { kind: "project"; name: string };
function clean(s: string) {
  return s.trim().replace(/^["“]|["”]$/g, "");
}
// Match only a direct request submitted in the composer. Never parse generated replies.
export function chatAction(text: string): ChatAction | undefined {
  const q = text
    .trim()
    .replace(/[.!?]$/, "")
    .replace(/^(?:(?:can|could|would) you )?(?:please )?/i, "");
  const project = q.match(
    /^(?:create|make|start|set up) (?:me )?(?:a |my )?(?:new )?project(?: (?:called |named |for (?:my |a )?)?(.+))?$/i,
  );
  if (project)
    return { kind: "project", name: clean(project[1] ?? "").slice(0, 70) };
}
