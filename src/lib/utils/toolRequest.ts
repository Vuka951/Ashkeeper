import { desktopWord, locationFor, folderRequest } from "./folders";
import {
  defaults,
  expand,
  ready,
  suggestion,
  type Command,
  type Plan,
} from "./plan";
export type Intent =
  | { kind: "images"; desktop: boolean }
  | { kind: "steps"; steps: Plan[] }
  | { kind: "edit"; value: string; before: string | null; after: string };
export function namedCommand(task: string, commands: Command[]) {
  const text = task.trim().replace(/^run (?:command )?/i, "");
  const matches = commands.filter(
    (c) =>
      text.toLowerCase() === c.name.toLowerCase() ||
      text.toLowerCase().startsWith(c.name.toLowerCase() + ":"),
  );
  if (matches.length !== 1) return;
  const command = matches[0];
  return { command, input: text.slice(command.name.length + 1).trim() };
}
// Match only the read-only request. Never repair command arguments or file paths.
export function imageRequest(
  task: string,
): Extract<Intent, { kind: "images" }> | undefined {
  const text = task.replace(/[\u200B-\u200D\uFEFF]/gu, "");
  if (
    !/\b(list|show|find|which|what)\b/i.test(text) ||
    !/\b(images?|photos?|pictures?|screenshots?)\b/i.test(text) ||
    /\b(duplicate|copies|move|delete|edit|remove|copy|change|rename|replace|update)\b/i.test(
      text,
    )
  )
    return;
  const desktop = desktopWord.test(text);
  if (!desktop && !locationFor(text) && !/\b(folder|directory)\b/i.test(text))
    return;
  return { kind: "images", desktop };
}
export function wantsTools(task: string) {
  if (imageRequest(task) || folderRequest(task)) return true;
  if (
    /^(?:(?:can|could|will|would) you |please |now )*(?:open|preview|inspect|check|rename|read|look for|locate|find|search for|show me)\b/i.test(
      task.trim(),
    ) &&
    /\b(files?|documents?|notes?|folders?|screenshots?|pictures?|images?|downloads|desktop|directories|pdfs?)\b|\.\w{1,8}\b/i.test(
      task,
    )
  )
    return true;
  if (locationFor(task) && /\b(find|search|list|look for|locate)\b/i.test(task))
    return true;
  if (
    /\b(duplicate|copy|copies|duplicates)\b/i.test(task) &&
    /\b(files?|screenshots?|screen shots?|pictures?|images?|photos?|desktop|folder|documents?|pdf|png|txt|md)\b/i.test(
      task,
    )
  )
    return true;
  if (
    /\b(find|locate|look for|search for)\b.+\b(on (my |the )?desktop|in (this |my |the )?folder)\b/i.test(
      task,
    )
  )
    return true;
  if (
    /\bfind\b.+\band\b.+\b(add|append|edit|replace|change|update|insert)\b/i.test(
      task,
    )
  )
    return true;
  return (
    /^(?:in |open )?.{1,80}\.(?:txt|md)\b.*\b(change|replace|edit|add|append|update)\b/i.test(
      task.trim(),
    ) ||
    /^(?:(?:can|could|will|would) you |please )*(?:find|search for|create|make|update|edit|append to|rename|change|replace|add)\b.*(?:\b(?:files?|folders?|directory|notes?)\b|\.(?:txt|md)\b)/i.test(
      task.trim(),
    )
  );
}
export function intent(raw: string, commands: Command[], task = ""): Intent {
  const clean = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  let item;
  try {
    item = JSON.parse(clean);
  } catch {
    throw Error(
      "I couldn’t work out the steps. Try a filename and a specific change.",
    );
  }
  // Some small models encode a missing original as an empty string.
  if (
    item?.kind === "edit" &&
    item.before === "" &&
    /\b(add|append|insert|include|put)\b/i.test(task)
  )
    item.before = null;
  if (
    item?.kind === "edit" &&
    Object.keys(item).length === 4 &&
    typeof item.value === "string" &&
    item.value.trim() &&
    item.value.length <= 80 &&
    !/[\\/\p{Cc}]/u.test(item.value) &&
    (item.before === null ||
      (typeof item.before === "string" &&
        item.before.trim() &&
        item.before.length <= 500)) &&
    typeof item.after === "string" &&
    item.after.trim() &&
    item.after.length <= 500
  )
    return {
      kind: "edit",
      value: item.value.trim(),
      before: item.before,
      after: item.after,
    };
  const { command, input } = suggestion(clean, commands);
  return stepsFor(command, input);
}
export function stepsFor(command: Command, input: string): Intent {
  if (
    !input.trim() &&
    command.steps.some(
      (s) =>
        s.value.includes("{input}") ||
        (s.kind === "append" && s.text.includes("{input}")),
    )
  )
    throw Error("Give me a value for this command.");
  const steps = expand(command.steps, input);
  if (!ready(steps, defaults))
    throw Error(
      "Check the names in your command. Use a single name without a path.",
    );
  return { kind: "steps", steps };
}
export function listResult(
  names: string[],
  limited: boolean,
  skipped: number,
  heading: string,
) {
  const visible = names.map((n) =>
    n.replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, "�").replaceAll("`", "ˋ"),
  );
  return (
    heading +
    " · " +
    names.length +
    (limited ? " or more" : "") +
    (skipped ? ". Some entries were skipped." : "") +
    (names.length
      ? "\n\n" + visible.map((n) => "- `" + n + "`").join("\n")
      : "")
  );
}
