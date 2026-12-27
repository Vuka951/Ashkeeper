export type AgendaFilter =
  "open" | "overdue" | "today" | "tomorrow" | "undated" | "done";
export type TaskCommand =
  | { kind: "help" }
  | { kind: "calendar" }
  | { kind: "week" }
  | { kind: "agenda"; filter: AgendaFilter | "next" | "review" }
  | { kind: "move"; title: string; when: string }
  | { kind: "status"; title: string; done: boolean }
  | { kind: "add"; title: string };

// Match only a direct, single-line request from the composer. Titles are
// opaque text, even when they contain other commands or tool names.
export function taskCommand(text: string): TaskCommand | undefined {
  const slash = /^\s*\/tasks?\b/i.test(text);
  if (text.length > 512 || /[\n\r]/.test(text))
    return slash ? { kind: "help" } : undefined;
  const q = text
    .trim()
    .replace(/^(?:(?:can|could|would) you )?(?:please )?/i, "");
  const query = q.toLowerCase().replace(/[.?!]$/, "");
  if (
    /^(?:\/tasks next|what(?: should i work on| task should i do) next|what(?:['’]s| is) my next task)$/.test(
      query,
    )
  )
    return { kind: "agenda", filter: "next" };
  if (
    /^(?:\/tasks review|review (?:my |the )?(?:project )?task schedule|check (?:my )?task deadlines)$/.test(
      query,
    )
  )
    return { kind: "agenda", filter: "review" };
  if (
    /^(?:\/tasks week|plan (?:my )?project tasks for the week|show (?:my )?weekly task plan)$/.test(
      query,
    )
  )
    return { kind: "week" };
  if (
    /^(?:\/tasks (?:calendar|import)|preview (?:a |my )?calendar file|import calendar tasks)$/.test(
      query,
    )
  )
    return { kind: "calendar" };
  const agenda =
    /^(?:\/tasks|(?:show|list)(?: me)?(?: my| the)? (?:project )?tasks)(?: (open|overdue|today|tomorrow|undated|done))?$/.exec(
      query,
    );
  if (agenda)
    return { kind: "agenda", filter: (agenda[1] ?? "open") as AgendaFilter };
  const due =
    /^what(?:['’]s| is| tasks are) (?:due (today|tomorrow)|(overdue))$/.exec(
      query,
    );
  if (due)
    return { kind: "agenda", filter: (due[1] ?? due[2]) as AgendaFilter };
  const move =
    /^(?:\/tasks move|(?:move|reschedule) (?:project )?task) (.+) to (.+)$/i.exec(
      q,
    );
  if (move)
    return { kind: "move", title: move[1].trim(), when: move[2].trim() };
  const status =
    /^(?:\/tasks (done|reopen)|(complete|reopen) (?:project )?task)[: ]+(.+)$/i.exec(
      q,
    );
  if (status)
    return {
      kind: "status",
      done: (status[1] ?? status[2]).toLowerCase() !== "reopen",
      title: status[3].trim(),
    };
  const add =
    /^(?:\/task\b|(?:add|create) (?:a |a new )?(?:project )?task\b)(?:\s*:\s*|\s+|$)(.*)$/i.exec(
      q,
    );
  if (add && !(/^list\b/i.test(add[1]) && !q.startsWith("/")))
    return { kind: "add", title: add[1].trim() };
  if (slash) return { kind: "help" };
}
