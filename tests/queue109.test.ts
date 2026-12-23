import { test, expect } from "vitest";
import {
  canRecover,
  queueJobs,
  recoverableQueue,
} from "../src/lib/queries/background";
import { recallCreations } from "../src/lib/utils/creationRecall";
import { queueKey, readQueued } from "../src/lib/utils/queuedMessages";

const image = { type: "image" as const, prompt: "fox", seconds: 1 };
const first = {
  jobId: "first",
  request: "Fox",
  tasks: [image],
  done: [{ content: "Fox" }],
};
const next = {
  jobId: "next",
  request: "Fox again",
  tasks: [image, image],
  done: [{ content: "Fox first" }],
};
const mixed = {
  ...first,
  interrupted: true,
  resumeQueue: true,
  waiting: [next],
};
test("Only a previously running safe queue can recover past a completed first plan", () => {
  expect(canRecover(mixed)).toBe(true);
  expect(canRecover({ ...mixed, resumeQueue: false })).toBe(false);
  expect(canRecover({ ...mixed, interrupted: false })).toBe(false);
  expect(canRecover({ ...mixed, waiting: [first] })).toBe(false);
  expect(queueJobs(mixed).flatMap((j) => j.tasks.slice(j.done.length))).toEqual(
    [image],
  );
  expect(
    recoverableQueue({ ...mixed, waiting: [{ ...next, mix: true }] }),
  ).toBe(false);
  expect(
    recoverableQueue({ ...mixed, waiting: [{ ...next, waiting: [first] }] }),
  ).toBe(false);
});
test("A queue cannot automatically replay edits, project changes or a reference that is unavailable", () => {
  for (const t of [
    { ...image, edit: true },
    { ...image, imageId: "img" },
    { ...image, additionalImageIds: ["file"] },
    { ...image, type: "world" as const },
    { ...image, after: "canvas" as const },
  ]) {
    expect(
      canRecover({ ...mixed, waiting: [{ ...next, tasks: [image, t] }] }),
    ).toBe(false);
  }
  expect(
    recoverableQueue({
      ...mixed,
      done: [{ content: "fox", changesProject: true }],
    }),
  ).toBe(false);
});
test("Persisted queue data cannot switch chats or carry files", () => {
  expect(queueKey("id")).toBe("ashkeeper.draft.queue.id");
  const message = { key: "first", text: "A fox" };
  expect(
    readQueued(
      JSON.stringify([
        { ...message, chat: "other", image: "file", scope: "*" },
      ]),
    ),
  ).toEqual([message]);
  expect(readQueued(null)).toEqual([]);
  for (const invalid of [
    {},
    [message, message],
    [{ key: "", text: "x" }],
    [{ key: "a", text: " " }],
    null,
  ]) {
    expect(() => readQueued(JSON.stringify(invalid))).toThrow();
  }
});
test("Recall the second most recent matching subject and compare two creations", () => {
  const rows: [string, string, string][] = [
    ["Journal", "music", "fox in the rain"],
    ["Journal", "image", "image of a frog"],
    ["Journal", "image", "fox with a book"],
    ["Woods", "image", "fox sleeping"],
  ];
  expect(recallCreations(rows, "What was my latest fox picture?", 300)).toEqual(
    ["image · fox with a book (chat Journal)"],
  );
  expect(
    recallCreations(rows, "Compare my last two fox pictures", 300),
  ).toEqual([
    "image · fox with a book (chat Journal)",
    "image · fox sleeping (chat Woods)",
  ]);
  expect(recallCreations(rows, "second most recent fox picture", 300)).toEqual([
    "image · fox sleeping (chat Woods)",
  ]);
  expect(
    recallCreations(rows, "What was my last dragon drawing?", 300),
  ).toEqual([]);
  expect(recallCreations(rows, "What was my last map?", 300)).toEqual([]);
});

import { followupKey, openQueue } from "../src/lib/utils/queuedMessages";

test("First-turn queue remains durable through save failure and moves once the chat exists", () => {
  const pending = followupKey("first", undefined, false)!;
  const chat = followupKey("first", "chat", false)!;
  const items = [
    { key: "1", text: "Fox" },
    { key: "2", text: "A book" },
  ];
  const disk = new Map<string, string>();
  let writes = 0,
    full = false;
  const storage = {
    getItem: (key: string) => disk.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (full) throw Error("Full");
      writes++;
      disk.set(key, value);
    },
    removeItem: (key: string) => {
      writes++;
      disk.delete(key);
    },
  };
  const fresh = openQueue(storage, pending);
  fresh.persist(fresh.items, pending);
  expect(writes).toBe(0);
  fresh.persist(items, pending);
  expect(openQueue(storage, pending).items).toEqual(items);
  expect(
    openQueue(storage, followupKey("different", undefined, false)).items,
  ).toEqual([]);
  full = true;
  expect(() => fresh.persist(items, chat)).toThrow();
  expect(openQueue(storage, pending).items).toEqual(items);
  full = false;
  fresh.persist(items, chat);
  expect(openQueue(storage, pending).items).toEqual([]);
  const saved = openQueue(storage, chat);
  saved.persist(saved.items, chat);
  expect(writes).toBe(3);
  expect(saved.items).toEqual(items);
  saved.persist([], chat);
  expect(disk.size).toBe(0);
});
test("Temporary follow-ups never read, migrate or write private drafts", () => {
  const fail = () => {
    throw Error("Disk access");
  };
  const key = followupKey("project", "tentative", true);
  const temp = openQueue(
    { getItem: fail, setItem: fail, removeItem: fail },
    key,
  );
  expect(temp.warning).toBe("");
  expect(temp.items).toEqual([]);
  temp.persist([{ key: "a", text: "Private" }], key);
  temp.persist([{ key: "a", text: "Private" }], queueKey("next"));
});

test("A full background queue only resumes unfinished work in order", () => {
  const jobs = Array.from({ length: 16 }, (_, i) => ({
    jobId: "job" + i,
    request: "Scene " + i,
    tasks: Array.from({ length: 12 }, (_, step) => ({
      type: step % 3 === 0 ? ("image" as const) : ("music" as const),
      prompt: i + ":" + step,
      seconds: 10,
    })),
    done: Array.from({ length: i < 8 ? 12 : i - 8 }, () => ({
      content: "finished",
    })),
  }));
  const record = {
    ...jobs[0],
    resumeQueue: true,
    interrupted: true,
    waiting: jobs.slice(1),
  };
  const restored = JSON.parse(JSON.stringify(record));
  expect(canRecover(restored)).toBe(true);
  const pending = queueJobs(restored).flatMap((job) =>
    job.tasks.slice(job.done.length).map((t) => t.prompt),
  );
  expect(pending).toHaveLength(68);
  expect(pending[0]).toBe("8:0");
  expect(pending.at(-1)).toBe("15:11");
  expect(canRecover({ ...record, waiting: [...record.waiting, first] })).toBe(
    false,
  );
});
