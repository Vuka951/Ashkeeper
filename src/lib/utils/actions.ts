import type { Cinder } from "../types/chat";
export type ChatAction =
  | { kind: "assistant"; profile: Cinder }
  | { kind: "use"; name: string }
  | { kind: "project"; name: string };
function clean(s: string) {
  return s.trim().replace(/^["“]|["”]$/g, "");
}
// Match only a direct request submitted in the composer. Never parse generated replies.
export function chatAction(text: string): ChatAction | undefined {
  const q = text
    .trim()
    .replace(/[.!?]$/, "")
    .replace(/^(?:(?:can|could|would) you )?(?:please )?/i, "");
  const use = q.match(
    /^(?:use|switch to) (?:the |my )?(?:assistant|cinder) (.+)$/i,
  );
  if (use) return { kind: "use", name: clean(use[1]) };
  const assistant = q.match(
    /^(?:create|make|build|set up) (?:me )?(?:an? |my )?(?:new )?(?:assistant|cinder)(?: (?:that |who |to |for )?(.+))?$/i,
  );
  if (assistant) {
    const named = q.match(
      /(?:assistant|cinder) (?:called|named) (.+?)(?: (?:that|who|to|for) (.+))?$/i,
    );
    const task = (named ? (named[2] ?? "") : (assistant[1] ?? "")).replace(
      /^helps me /i,
      "help me ",
    );
    const short = task.replace(/^help me /i, "").replace(/^write /i, "");
    const name = named
      ? clean(named[1])
      : short
        ? short[0].toUpperCase() + short.slice(1) + " assistant"
        : "";
    return {
      kind: "assistant",
      profile: {
        name: name.slice(0, 48),
        instruction: task
          ? (
              "Your job is to " +
              task +
              ". Ask for missing details when needed. Give concrete examples and respect my constraints."
            ).slice(0, 1600)
          : "",
      },
    };
  }
  const project = q.match(
    /^(?:create|make|start|set up) (?:me )?(?:a |my )?(?:new )?project(?: (?:called |named |for (?:my |a )?)?(.+))?$/i,
  );
  if (project)
    return { kind: "project", name: clean(project[1] ?? "").slice(0, 70) };
}
