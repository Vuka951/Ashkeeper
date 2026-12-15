export type Plan =
  | { kind: "find" | "create"; value: string }
  | { kind: "append"; value: string; text: string };
export type Command = { id: string; name: string; steps: Plan[] };
export type Mode = "ask" | "allow" | "block";
export type Permissions = Record<Plan["kind"], Mode>;
export const actions = {
  find: "Find files",
  create: "Create folder",
  append: "Append to note",
} as const;
export const kinds = ["find", "create", "append"] as const;
export const defaults: Permissions = {
  find: "ask",
  create: "ask",
  append: "ask",
};
export const blank = (): Plan => ({ kind: "find", value: "" });
export function needsInput(steps: Plan[]) {
  return steps.some(
    (s) =>
      s.value.includes("{input}") ||
      (s.kind === "append" && s.text.includes("{input}")),
  );
}
export function expand(steps: Plan[], input: string) {
  const fill = (text: string) =>
    text.replaceAll("{input}", () => input.trim()).trim();
  return steps.map((step): Plan =>
    step.kind === "append"
      ? { ...step, value: fill(step.value), text: fill(step.text) }
      : { ...step, value: fill(step.value) },
  );
}
export function ready(steps: Plan[], permissions: Permissions) {
  return (
    steps.length > 0 &&
    steps.length <= 5 &&
    steps.every(
      (step) =>
        permissions[step.kind] &&
        permissions[step.kind] !== "block" &&
        step.value &&
        step.value.length <= 80 &&
        !/[\\/\p{Cc}]/u.test(step.value) &&
        (step.kind === "find" ||
          (/^[\p{L}\p{N} ._()-]+$/u.test(step.value) &&
            !step.value.startsWith(".") &&
            !step.value.endsWith("."))) &&
        (step.kind !== "append" ||
          (/\.(md|txt)$/i.test(step.value) &&
            step.text &&
            step.text.length <= 500)),
    )
  );
}
function parse(raw: string) {
  try {
    return JSON.parse(
      raw
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, ""),
    );
  } catch {
    return null;
  }
}
export function parsePlan(raw: string): Plan {
  const data = parse(raw);
  if (
    data &&
    Object.keys(data).length === 2 &&
    (data.kind === "find" || data.kind === "create") &&
    typeof data.value === "string" &&
    data.value.trim() &&
    ready([data], defaults)
  )
    return { kind: data.kind, value: data.value.trim() };
  throw Error(
    "The Keeper couldn’t match that request. Try a filename or the name of a saved Bonfire.",
  );
}
export function suggestion(raw: string, commands: Command[]) {
  const data = parse(raw);
  // Some small models quote numeric choices, even with an integer example.
  const index =
    typeof data?.command === "string" && /^[1-9]\d?$/.test(data.command)
      ? Number(data.command)
      : data?.command;
  if (
    data &&
    Number.isInteger(index) &&
    index > 0 &&
    index <= commands.length &&
    Object.keys(data).length === 2 &&
    typeof data.input === "string" &&
    data.input.length <= 500
  ) {
    const command = commands[index - 1];
    if (command.name.trim().toLowerCase() === data.input.trim().toLowerCase())
      return { command, input: "" };
    return { command, input: data.input };
  }
  return { command: { id: "", name: "", steps: [parsePlan(raw)] }, input: "" };
}
