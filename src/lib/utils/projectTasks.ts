import { checkTaskLinks } from "./taskLinks";
import { validDay } from "./taskDate";
export type ProjectTask = {
  id: string;
  title: string;
  done: boolean;
  due?: string;
  after?: string;
  important?: boolean;
  chat?: string;
};
export type TaskList = { revision: string; items: ProjectTask[] };
export const taskLimit = 500;
export const titleLimit = 240;

function validTitle(title: unknown): title is string {
  return (
    typeof title === "string" &&
    title.trim().length > 0 &&
    title.length <= titleLimit &&
    !/[\u0000-\u001f\u007f]/.test(title)
  );
}
export function readTaskList(value: unknown): TaskList {
  if (value === null) return { revision: "", items: [] };
  const data = value as TaskList;
  const ids = new Set<string>();
  if (
    typeof data?.revision !== "string" ||
    !Array.isArray(data.items) ||
    data.items.length > taskLimit ||
    data.items.some((item) => {
      if (
        !item ||
        typeof item.id !== "string" ||
        !/^[a-zA-Z0-9-]{1,64}$/.test(item.id) ||
        ids.has(item.id) ||
        !validTitle(item.title) ||
        (item.important !== undefined && typeof item.important !== "boolean") ||
        (item.chat !== undefined &&
          (typeof item.chat !== "string" ||
            !item.chat ||
            item.chat.length > 128)) ||
        (item.due !== undefined && !validDay(item.due)) ||
        typeof item.done !== "boolean"
      )
        return true;
      ids.add(item.id);
      return false;
    })
  )
    throw Error(
      "This project task list could not be read safely. It has not been changed.",
    );
  checkTaskLinks(data.items);
  return data;
}

export function addTasks(
  items: ProjectTask[],
  titles: string[],
  chat?: string,
) {
  const names = new Set(
    items.filter((t) => !t.done).map((t) => taskKey(t.title)),
  );
  const added: ProjectTask[] = [];
  for (const text of titles) {
    const title = text.trim();
    if (!validTitle(title))
      throw Error("Each task needs a single line of up to 240 characters.");
    const key = taskKey(title);
    if (names.has(key)) continue;
    names.add(key);
    added.push({ id: crypto.randomUUID(), title, done: false, chat });
  }
  if (!added.length) throw Error("These tasks are already open.");
  if (items.length + added.length > taskLimit)
    throw Error(
      "Keep up to 500 tasks per project. Remove old tasks before adding more.",
    );
  return [...items, ...added];
}
export function taskKey(title: string) {
  return title.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
}

export function editTask(
  items: ProjectTask[],
  original: ProjectTask,
  next: ProjectTask,
) {
  const current = items.find((t) => t.id === original.id);
  if (!current || JSON.stringify(current) !== JSON.stringify(original))
    throw Error("This task changed. Reopen it before saving.");
  const title = next.title.trim();
  if (!validTitle(title)) throw Error("Give this task a single-line title.");
  if (
    !current.done &&
    items.some(
      (t) =>
        t.id !== current.id && !t.done && taskKey(t.title) === taskKey(title),
    )
  )
    throw Error("That task is already open.");
  return items.map((t) =>
    t === current
      ? {
          ...current,
          title,
          due: next.due,
          after: next.after,
          important: next.important,
          chat: next.chat,
        }
      : t,
  );
}
