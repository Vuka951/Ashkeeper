import { Channel, invoke } from "@tauri-apps/api/core";
import { useSyncExternalStore } from "react";

type State =
  "Queued" | "Downloading" | "Paused" | "Cancelled" | "Complete" | "Failed";
export type Job = {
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
function publish() {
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
    if (!job.channel) job.reject("Download cancelled.");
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
): Promise<T> {
  const key = command + ":" + JSON.stringify(args);
  const existing = jobs.find((j) => j.key === key && pending(j));
  if (existing) return existing.promise as Promise<T>;
  let resolve!: (value: T) => void, reject!: (error: string) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  const job: Job = {
    key,
    name,
    total,
    bytes: 0,
    speed: 0,
    updated: 0,
    previous: 0,
    state: "Queued",
    promise,
    reject,
    group,
    start: () => void run(),
  };
  async function run() {
    try {
      if (command === "studio_install") {
        const status = await invoke<Record<string, number>>("studio_status");
        job.total = status[args.kind] ?? total;
      }
      if (job.state !== "Downloading") return;

      const progress = new Channel<number>((n) => {
        if (!pending(job)) return;
        const now = Date.now();
        if (n < job.bytes || !n) {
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
        publish();
      });
      job.channel = progress;
      const result = await invoke<T>(command, { ...args, progress });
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
