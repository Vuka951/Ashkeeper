import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { checkpoint, runTask, type PlanRecord } from "./creative";
import { readWork, writeWork } from "./work";

export function queueJobs(record: PlanRecord) {
  const { waiting, ...first } = record;
  const jobs = [first, ...(waiting ?? [])];
  if (
    jobs.length > 16 ||
    jobs.some(
      (job) =>
        !Array.isArray(job.tasks) ||
        !Array.isArray(job.done) ||
        job.tasks.length > 12 ||
        job.done.length > job.tasks.length ||
        job.tasks
          .slice(job.done.length)
          .some(
            (t) =>
              t.edit ||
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
    completed >= 0 &&
    completed < tasks.length &&
    tasks.every(
      (t) =>
        t &&
        !t.edit &&
        !t.recording &&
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
export function canRecover(job: PlanRecord) {
  return !!(
    job?.interrupted &&
    job.jobId &&
    !job.waiting?.length &&
    !job.mix &&
    Array.isArray(job.done) &&
    (job.tasks?.length === 1 || job.resumeSteps === true) &&
    safeRestart(job.tasks, job.done.length)
  );
}
export type QueueGroup = { scope: string; record: PlanRecord; name?: string };
// Work belongs to its original scope. Publish to chat only on review.
export function useBackground() {
  const client = useQueryClient();
  const paused = useRef(false);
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
        // Consume a crash marker before starting. Never loop on a failing job.
        if (record.interrupted) {
          await verify();
          jobs[0].interrupted = false;
          const claimed = { ...record, interrupted: false };
          await writeWork(scope, "pending-plan", claimed);
          previous = JSON.stringify(claimed);
          client.setQueryData(["pending-plan", scope], claimed);
        }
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
              job.done
                .map((r) => r.content)
                .join("\n")
                .slice(-5000),
              undefined,
              false,
              job.done,
            );
            await verify();
            job.done = checkpoint(job.request, job.tasks, [
              ...job.done,
              result,
            ]).done;
            const next = structuredClone({
              ...jobs[0],
              waiting: jobs.slice(1),
            });
            await writeWork(scope, "pending-plan", next);
            previous = JSON.stringify(next);
            client.setQueryData(["pending-plan", scope], next);
            count++;
          }
          if (prefs?.notify && initial !== job.done.length)
            void invoke("job_attention").catch(() => {});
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
      report("Pausing after this step…");
    },
  };
}
