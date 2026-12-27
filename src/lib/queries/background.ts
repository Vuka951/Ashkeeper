import { handoff, verifyOutput } from "../utils/team";
import { linkProblem } from "../utils/plan";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { checkpoint, runTask, type PlanRecord } from "./creative";
import { readWork, writeWork } from "./work";

export function queueJobs(record: PlanRecord) {
  const { waiting, ...first } = record;
  const jobs: PlanRecord[] = [first, ...(waiting ?? [])];
  if (
    jobs.length > 16 ||
    jobs.some(
      (job) =>
        !Array.isArray(job.tasks) ||
        !job.tasks.length ||
        !Array.isArray(job.done) ||
        job.tasks.length > 12 ||
        job.done.length > job.tasks.length ||
        !!linkProblem(job.tasks, job.done) ||
        job.tasks
          .slice(job.done.length)
          .some(
            (t) =>
              !t ||
              t.edit ||
              !!t.imageId ||
              !!t.additionalImageIds?.length ||
              !!t.recording ||
              !["song", "sfx", "image", "music", "text", "map"].includes(
                t.type,
              ) ||
              !t.prompt?.trim() ||
              !Number.isInteger(t.seconds) ||
              t.seconds < 1 ||
              t.seconds > 120,
          ),
    )
  )
    throw Error(
      "Review projects, world changes and source edits individually before running this queue.",
    );
  return jobs;
}

export function safeRestart(tasks: PlanRecord["tasks"], completed: number) {
  return (
    Array.isArray(tasks) &&
    tasks.length > 0 &&
    tasks.length <= 12 &&
    !linkProblem(tasks) &&
    completed >= 0 &&
    completed < tasks.length &&
    tasks.every(
      (t) =>
        t &&
        !t.edit &&
        !t.recording &&
        !t.imageId &&
        !t.additionalImageIds?.length &&
        !t.after &&
        !t.campaign &&
        ["text", "map", "image", "music", "sfx", "song"].includes(t.type) &&
        typeof t.prompt === "string" &&
        !!t.prompt.trim() &&
        Number.isInteger(t.seconds) &&
        t.seconds >= 1 &&
        t.seconds <= 120,
    )
  );
}
// Explicit background runs can include multiple eligible jobs. An older
// checkpoint with a waiting list alone never grants permission to run it.
type BackgroundRecord = PlanRecord & { resumeQueue?: boolean };
export function recoverableQueue(record: PlanRecord) {
  try {
    const jobs = queueJobs(record);
    return (
      jobs.some((job) => job.done.length < job.tasks.length) &&
      jobs.every(
        (job) =>
          !!job.jobId &&
          !job.mix &&
          !job.waiting?.length &&
          safeRestart(job.tasks, 0) &&
          job.done.every(
            (output) =>
              typeof output?.content === "string" &&
              !output.projectId &&
              !output.changesProject &&
              !output.undoEventId,
          ),
      )
    );
  } catch {
    return false;
  }
}
export function canRecover(job: BackgroundRecord) {
  if (job?.resumeQueue === true)
    return job.interrupted === true && recoverableQueue(job);
  return !!(
    job?.interrupted &&
    job.jobId &&
    !job.waiting?.length &&
    !job.mix &&
    Array.isArray(job.done) &&
    (job.tasks?.length === 1 || job.resumeSteps === true) &&
    safeRestart(job.tasks, job.done.length) &&
    !linkProblem(job.tasks, job.done)
  );
}
export type QueueGroup = { scope: string; record: PlanRecord; name?: string };
// Work belongs to its original scope. Publish to chat only on review.
export function useBackground() {
  const client = useQueryClient();
  const paused = useRef(false);
  const disarm = useRef<(() => Promise<void>) | undefined>(undefined);
  const [progress, report] = useState("");
  const run = useMutation({
    mutationFn: async ({
      model,
      groups,
    }: {
      model?: string;
      groups: QueueGroup[];
    }) => {
      paused.current = false;
      report("Preparing…");
      for (const { record, scope, name } of groups) {
        if (paused.current) return "Paused";
        const jobs = queueJobs(structuredClone(record));
        let previous = JSON.stringify(record);
        async function verify() {
          if (
            JSON.stringify(await readWork(scope, "pending-plan")) !== previous
          )
            throw Error("Queue changed. Review it before continuing.");
        }
        // A crash marker belongs only to a run the user explicitly started.
        // Consume it before a recovery attempt, even if this process crashes too.
        const arm = !record.interrupted && recoverableQueue(record);
        let armed = !!record.interrupted;
        let writes = Promise.resolve();
        const persist = (interrupted: boolean) => {
          const next = structuredClone({
            ...jobs[0],
            waiting: jobs.slice(1),
            interrupted,
            resumeQueue: interrupted,
          });
          writes = writes.then(async () => {
            await verify();
            await writeWork(scope, "pending-plan", next);
            previous = JSON.stringify(next);
            armed = interrupted;
            client.setQueryData(["pending-plan", scope], next);
          });
          return writes;
        };
        // A pause during a slow render must reach disk before its engine exits.
        disarm.current = async () => {
          await writes;
          if (armed) await persist(false);
        };
        try {
          if (record.interrupted || arm) await persist(arm);
          const started = Date.now();
          let count = 0;
          const total = jobs.reduce(
            (n, j) => n + j.tasks.length - j.done.length,
            0,
          );
          for (const job of jobs) {
            const prefs = job.preferences;
            const initial = job.done.length;
            for (const task of job.tasks.slice(initial)) {
              if (paused.current) return "Paused";
              await verify();
              if (prefs?.ac || prefs?.reserve)
                await invoke("check_budget", {
                  ac: prefs.ac,
                  reserve: prefs.reserve,
                });
              if (paused.current) return "Paused";
              const estimate = count
                ? " · ~" +
                  Math.ceil(
                    ((Date.now() - started) * (total - count)) / count / 1000,
                  ) +
                  "s left"
                : "";
              report(
                (name ? name + " · " : "") +
                  "Background " +
                  (count + 1) +
                  "/" +
                  total +
                  " · " +
                  (task.expert || task.type) +
                  estimate,
              );
              const result = await runTask(
                task,
                job.done[0]?.projectId ?? (scope || undefined),
                prefs?.model ?? model,
                handoff(job.tasks, job.done),
                undefined,
                false,
                job.done,
                job.chatId,
                undefined,
                undefined,
                "thinking" in job && job.thinking === true,
              );
              verifyOutput(task, result);
              job.done = checkpoint(job.request, job.tasks, [
                ...job.done,
                result,
              ]).done;
              await persist(arm && !paused.current && count + 1 < total);
              count++;
            }
            if (prefs?.notify && initial !== job.done.length)
              void invoke("job_attention").catch(() => {});
          }
        } finally {
          const stop = disarm.current;
          disarm.current = undefined;
          await stop();
        }
      }
      report("");
      return "Ready for review";
    },
    onSettled: (_, __, v) => {
      for (const key of [
        ...v.groups.map((g) => ["pending-plan", g.scope]),
        ["studio-history"],
        ["canvas-history"],
      ])
        void client.invalidateQueries({ queryKey: key });
    },
  });
  return {
    run,
    progress,
    pause: () => {
      paused.current = true;
      // The mutation also awaits this write and reports storage errors.
      void disarm.current?.().catch(() => {});
      report("Pausing after this step…");
    },
  };
}
