import { Channel, invoke } from "@tauri-apps/api/core";
import { useSyncExternalStore } from "react";

const storageKey = "ashkeeper.transfers.v1";
const commands = new Map([
  ["download", "variant"],
  ["download_image_model", "variant"],
  ["hub_download", "id"],
  ["install_vision", "id"],
  ["studio_install", "kind"],
  ["download_whisper", ""],
  ["download_kokoro", ""],
  ["install_python", ""],
  ["install_encoder", ""],
]);
type Checkpoint = { token: string; bytes: number; paused: boolean };
type Saved = Checkpoint & {
  command: string;
  args: Record<string, string>;
  name: string;
  total: number;
};
function valid(v: Saved) {
  if (
    !v ||
    typeof v.token !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(v.token) ||
    typeof v.name !== "string" ||
    !Number.isSafeInteger(v.total) ||
    v.total < 0 ||
    !Number.isSafeInteger(v.bytes) ||
    v.bytes < 0 ||
    typeof v.paused !== "boolean"
  )
    return false;
  const arg = commands.get(v.command);
  return (
    arg !== undefined &&
    v.args &&
    typeof v.args === "object" &&
    !Array.isArray(v.args) &&
    (arg
      ? Object.keys(v.args).length === 1 && typeof v.args[arg] === "string"
      : !Object.keys(v.args).length)
  );
}
let restoring = false;
let lastSaved = "";
function save() {
  if (restoring) return;
  const data = JSON.stringify(
    jobs
      .filter(pending)
      .map(({ command, args, token, bytes, name, total, state }) => ({
        command,
        args,
        token,
        bytes,
        name,
        total,
        paused: state === "Paused",
      })),
  );
  if (data === lastSaved) return;
  try {
    localStorage.setItem(storageKey, data);
    lastSaved = data;
  } catch {
    console.warn("Could not save the download queue.");
  }
}
export function restoreDownloads(refresh: () => void) {
  let data: unknown;
  try {
    data = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
  } catch {
    return;
  }
  if (!Array.isArray(data)) return;
  restoring = true;
  const seen = new Set<string>();
  for (const entry of data) {
    if (!valid(entry) || seen.has(entry.token)) continue;
    seen.add(entry.token);
    void enqueue(
      entry.command,
      entry.args,
      entry.name,
      entry.total,
      () => {},
      undefined,
      entry,
    ).then(refresh, refresh);
  }
  restoring = false;
  save();
  schedule();
}
type State =
  "Queued" | "Downloading" | "Paused" | "Cancelled" | "Complete" | "Failed";
export type Job = {
  token: string;
  command: string;
  args: Record<string, string>;
  retryAt?: number;
  key: string;
  name: string;
  total: number;
  bytes: number;
  speed: number;
  updated: number;
  previous: number;
  state: State;
  error?: string;
  changing?: boolean;
  group?: string;
  channel?: Channel<number>;
  start: () => void;
  promise: Promise<unknown>;
  reject: (error: string) => void;
};
let jobs: Job[] = [];
const listeners = new Set<() => void>();
function publish(checkpoint = true) {
  if (checkpoint) save();
  jobs = [...jobs];
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useDownloads() {
  return useSyncExternalStore(subscribe, () => jobs);
}
export const pending = (job: Job) =>
  ["Queued", "Downloading", "Paused"].includes(job.state);
export function clearFinished() {
  jobs = jobs.filter(pending);
  publish();
}
function schedule() {
  if (restoring) return;
  if (jobs.some((j) => j.state === "Downloading")) return;
  const job = jobs.find(
    (j) =>
      j.state === "Queued" &&
      !j.changing &&
      !(
        j.key.startsWith("studio_install:") &&
        jobs.some(
          (k) =>
            k !== j &&
            k.key.startsWith("studio_install:") &&
            k.state === "Paused" &&
            k.channel,
        )
      ),
  );
  if (!job) return;
  job.state = "Downloading";
  job.updated = Date.now();
  job.speed = 0;
  job.previous = job.bytes;
  publish();
  if (job.channel) void control(job, "resume");
  else job.start();
}
export async function control(job: Job, action: "pause" | "resume" | "cancel") {
  if (!pending(job) || job.changing) return;
  job.error = undefined;
  if (action === "resume" && job.state === "Paused") {
    job.state = "Queued";
    publish();
    schedule();
    return;
  }
  if (job.channel) {
    job.changing = true;
    publish();
    try {
      await invoke("transfer_control", { id: job.channel.id, action });
    } catch (e) {
      if (pending(job)) {
        job.error = String(e);
        if (action === "resume") job.state = "Paused";
      }
      return;
    } finally {
      job.changing = false;
      publish();
    }
  }
  if (!pending(job)) return;
  if (action === "pause") job.state = "Paused";
  if (action === "cancel") {
    job.state = "Cancelled";
    if (!job.channel) {
      void invoke("transfer_finish", { token: job.token }).catch(() => {});
      job.reject("Download cancelled.");
    }
  }
  publish();
  schedule();
}
export function stopGroup(group: string) {
  for (const job of jobs)
    if (
      job.group === group &&
      (job.state === "Queued" || job.state === "Paused")
    )
      void control(job, "cancel");
}
export function enqueue<T = void>(
  command: string,
  args: Record<string, string>,
  name: string,
  total: number,
  report: (bytes: number) => void,
  group?: string,
  checkpoint?: Checkpoint,
): Promise<T> {
  const key = command + ":" + JSON.stringify(args);
  const existing = jobs.find((j) => j.key === key && pending(j));
  if (existing) {
    if (checkpoint && checkpoint.token !== existing.token)
      void invoke("transfer_finish", { token: checkpoint.token }).catch(
        () => {},
      );
    return existing.promise as Promise<T>;
  }
  let resolve!: (value: T) => void, reject!: (error: string) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  const job: Job = {
    key,
    command,
    args,
    token: checkpoint?.token ?? crypto.randomUUID(),
    name,
    total,
    bytes: checkpoint?.bytes ?? 0,
    speed: 0,
    updated: 0,
    previous: 0,
    state: checkpoint?.paused ? "Paused" : "Queued",
    promise,
    reject,
    group,
    start: () => void run(),
  };
  async function run() {
    job.changing = true;
    try {
      if (command === "studio_install") {
        const status = await invoke<Record<string, number>>("studio_status");
        job.total = status[args.kind] ?? total;
      }
      let first = true;
      let checkpointAt = 0;

      const progress = new Channel<number>((n) => {
        if (!pending(job)) return;
        const now = Date.now();
        if (first || n < job.bytes || !n) {
          first = false;
          job.previous = n;
          job.updated = now;
          job.speed = 0;
        }
        job.bytes = n;
        if (now - job.updated >= 400) {
          const rate = ((n - job.previous) * 1000) / (now - job.updated);
          job.speed = job.speed ? job.speed * 0.65 + rate * 0.35 : rate;
          job.updated = now;
          job.previous = n;
        }
        report(n);
        publish(now >= checkpointAt);
        if (now >= checkpointAt) checkpointAt = now + 1000;
      });
      job.channel = progress;
      const retry = new Channel<number>((seconds) => {
        job.retryAt = seconds ? Date.now() + 1000 * seconds : undefined;
        job.previous = job.bytes;
        job.updated = Date.now();
        job.speed = 0;
        publish();
      });
      await invoke("transfer_prepare", {
        id: progress.id,
        token: job.token,
        retry,
      });
      job.changing = false;
      publish();
      const result = await invoke<T>(command, {
        ...args,
        progress,
        token: job.token,
      });
      job.state = "Complete";
      job.error = undefined;
      resolve(result);
    } catch (e) {
      if (String(e) === "Download cancelled.") job.state = "Cancelled";
      if (job.state !== "Cancelled") {
        job.state = "Failed";
        job.error = String(e);
      }
      reject(String(e));
    } finally {
      job.changing = false;
      void invoke("transfer_finish", {
        id: job.channel?.id,
        token: job.token,
      }).catch(() => {});
      job.channel = undefined;
      if (!pending(job)) job.start = () => {};
      publish();
      schedule();
    }
  }
  jobs = jobs.filter(
    (j, i) => pending(j) || (j.key !== key && i >= jobs.length - 50),
  );
  jobs.push(job);
  publish();
  schedule();
  return promise;
}
