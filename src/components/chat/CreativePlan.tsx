import { handoff, verifyOutput } from "../../lib/utils/team";
import { pinEngine, readChoices } from "../../lib/utils/toolPreferences";
import Hearth from "../shared/Hearth";
import { safeRestart } from "../../lib/queries/background";
import { CampaignReview } from "../projects/Campaign";
import { invoke } from "@tauri-apps/api/core";
import {
  advance,
  enqueuePlan,
  type PlanRecord,
} from "../../lib/queries/creative";
import { layerTiming } from "../../lib/utils/soundscape";
import { clip } from "../../lib/utils/timeline";
import { readWork } from "../../lib/queries/work";
import { CHECKBOX } from "../../lib/constants/styles";
import { useEffect, useContext, useState, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { stop } from "../../lib/queries/desktop";
import { writeWork } from "../../lib/queries/work";
import {
  checkpoint,
  runTask,
  write,
  type Output,
} from "../../lib/queries/creative";
import {
  type Task,
  insertBrief,
  removeStep,
  linkProblem,
} from "../../lib/utils/plan";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { Square } from "lucide-react";
import Sheet, { InlineSheet } from "../shared/Sheet";

export default function CreativePlan({
  tasks,
  sideBusy,
  endVoice,
  rendering,
  pose,
  setup,
  attached,
  chatId,
  queued,
  backlog,
  reference,
  request,
  scope,
  restored,
  thinking,
  model,
  project,
  close,
  finish,
}: {
  tasks: Task[];
  sideBusy?: boolean;
  endVoice?: () => void;
  rendering?: (active: boolean) => void;
  pose?: (activity: import("../shared/Hearth").Activity) => void;
  setup: (target: "canvas" | "studio") => void;
  attached?: boolean;
  chatId: string;
  queued: () => void;
  backlog?: PlanRecord;
  reference?: (id?: string) => Promise<string | undefined>;
  request: string;
  scope?: string;
  restored?: Output[];
  thinking?: boolean;
  model?: string;
  project?: string;
  close: () => void;
  finish: (results: Output[], after?: Task["after"], planId?: string) => void;
}) {
  const [ephemeral, forget] = useState(false);
  const [mix, combine] = useState(restored ? !!backlog?.mix : false);
  const pref = restored ? backlog?.preferences : undefined;
  const [notify, bell] = useState(pref?.notify ?? false),
    [ac, plug] = useState(pref?.ac ?? false),
    [reserve, budget] = useState(pref?.reserve ?? 0);
  const preferences = { ac, reserve, notify, model: pref?.model ?? model };
  const inline = useContext(InlineSheet);
  const [jobId] = useState(
    () => (restored && backlog?.jobId) || crypto.randomUUID(),
  );
  const waiting = !!backlog && !restored && backlog.jobId !== jobId;
  const started = useRef(false);
  const client = useQueryClient();
  const [list, set] = useState(() => {
    if (restored) return tasks;
    const choices = readChoices();
    return tasks.map((task) => pinEngine(task, choices));
  });
  const [completed, update] = useState<Output[]>(restored ?? []);
  const [draftFrame, paint] = useState<{ index: number; png: string }>();
  const [current, focus] = useState(0);
  const cancel = useRef(false);
  const latestCheckpoint = useRef<PlanRecord | undefined>(undefined);
  function change(i: number, fields: Partial<Task>) {
    set(list.map((s, j) => (i === j ? { ...s, ...fields } : s)));
  }
  const draft = useMutation({
    mutationFn: async (i: number) => ({
      i,
      lyrics: await write(
        model,
        "Write only original singable lyrics. Use short lines and [Verse] and [Chorus] tags. No title or commentary. Limit the lyrics to " +
          Math.ceil(list[i].seconds / 3) +
          " lines.",
        list[i].prompt,
      ),
    }),
    onSuccess: ({ i, lyrics }) => change(i, { lyrics }),
  });
  const schedule = useMutation({
    mutationFn: async () => {
      if (scope === undefined) return;
      const pending = {
        thinking,
        jobId,
        request,
        preferences,
        tasks: list,
        chatId,
        mix,
        done: [],
      };
      const record = enqueuePlan(backlog, pending);
      await writeWork(scope, "pending-plan", record);
      client.setQueryData(["pending-plan", scope], record);
    },
    onSuccess: queued,
  });
  const run = useMutation({
    mutationFn: async () => {
      cancel.current = false;
      const results = [...completed];
      const save = async () => {
        if (scope === undefined || attached) return;
        const record = {
          ...checkpoint(request, list, results),
          interrupted:
            inline &&
            !restored &&
            !cancel.current &&
            !backlog?.waiting?.length &&
            !mix &&
            safeRestart(list, results.length),
          resumeSteps: true,
          thinking,
          jobId,
          preferences,
          chatId,
          mix,
          waiting: backlog?.waiting,
        };
        latestCheckpoint.current = record;
        await writeWork(scope, "pending-plan", record);
        if (latestCheckpoint.current === record)
          client.setQueryData(["pending-plan", scope], record);
      };
      await save();
      for (let i = results.length; i < list.length; i++) {
        paint(undefined);
        focus(i);
        if (cancel.current) throw Error("Paused between steps.");
        if (ac || reserve) await invoke("check_budget", { ac, reserve });
        if (cancel.current) throw Error("Paused between steps.");
        const task = list[i];
        const result = await runTask(
          task,
          results[0]?.projectId ?? project,
          preferences.model,
          handoff(list, results),
          async (id) =>
            id
              ? reference?.(id)
              : (results.findLast((r) => r.images?.length)?.images?.[0]?.png ??
                reference?.()),
          scope === undefined && ephemeral,
          results,
          chatId,
          inline && task.type === "image"
            ? (png) => {
                if (!cancel.current) paint({ index: i, png });
              }
            : undefined,
          () => cancel.current,
          thinking,
        );
        paint(undefined);
        verifyOutput(task, result);
        results.push(result);
        update([...results]);
        await save();
        if (result.projectId)
          await client.invalidateQueries({ queryKey: ["projects"] });
      }
      if (cancel.current && mix) throw Error("Stopped before mixing.");
      if (mix && scope !== undefined) {
        const location = results[0]?.projectId ?? scope;
        const mixes = await readWork<{ value: unknown[] }>(location, "mixes");
        const sounds = results.flatMap((r) =>
          (r.audio ?? []).map((sound) => ({
            sound,
            layer: r.media?.soundLayer,
          })),
        );
        const span = Math.max(...sounds.map(({ sound }) => sound.seconds));
        const tracks = sounds.map(({ sound, layer }, i) => {
          const timing = layerTiming(layer, sound.seconds, span);
          return {
            ...clip(sound.id, sound.seconds),
            occasional: !layer && sound.kind === "sfx",
            gain: layer ? timing.level : sound.kind === "music" ? 40 : 65,
            start: layer ? timing.start : sound.kind === "sfx" ? i * 2 : 0,
            fadeIn: 0.25,
            fadeOut: 0.4,
          };
        });
        if (cancel.current) throw Error("Stopped before saving the mix.");
        if (tracks.length)
          await writeWork(location, "mixes", {
            value: [
              { name: request.slice(0, 60), tracks },
              ...(mixes?.value ?? []),
            ],
          });
      }
      return results;
    },
    onSuccess: () => {
      for (const key of [
        "studio-history",
        "canvas-history",
        "workspace-images",
      ])
        void client.invalidateQueries({ queryKey: [key] });
      if (notify) void invoke("job_attention").catch(() => {});
    },
    onError: async () => {
      endVoice?.();
      if (scope === undefined || attached) return;
      const saved = await readWork<PlanRecord>(scope, "pending-plan").catch(
        () => null,
      );
      if (saved?.jobId === jobId && saved.interrupted) {
        const paused = { ...saved, interrupted: false };
        await writeWork(scope, "pending-plan", paused);
        client.setQueryData(["pending-plan", scope], paused);
      }
    },
  });
  const delivered = useRef(false);
  useEffect(() => {
    rendering?.(run.isPending);
    if (run.isPending && list[current]) pose?.(taskPose(list[current]));
    if (run.isSuccess && !sideBusy && !delivered.current) {
      delivered.current = true;
      finish(
        run.data,
        list.find((t) => t.after)?.after,
        restored && !latestCheckpoint.current ? backlog?.jobId : jobId,
      );
    }
  }, [run.isSuccess, run.isPending, sideBusy, current, pose]);
  const pending =
    !!sideBusy || run.isPending || draft.isPending || schedule.isPending;
  async function back() {
    if (pending) return;
    if (restored && !run.isSuccess && !run.error) {
      close();
      return;
    }
    if (
      !completed.length &&
      !restored &&
      scope !== undefined &&
      backlog?.jobId === jobId
    ) {
      const next = advance(backlog);
      try {
        await writeWork(scope, "pending-plan", next);
        client.setQueryData(["pending-plan", scope], next);
      } catch {
        close();
        return;
      }
    }
    if (completed.length)
      finish(
        completed,
        undefined,
        restored && !latestCheckpoint.current ? backlog?.jobId : jobId,
      );
    else close();
  }
  const linkError = linkProblem(list, completed);
  const invalid =
    !!linkError ||
    list.length > 12 ||
    list.filter((t) => t.type === "image").length > 4 ||
    list.some(
      (t, i) =>
        !t.prompt.trim() ||
        (t.seed !== undefined &&
          (!Number.isInteger(t.seed) || t.seed < 0 || t.seed > 2147483647)) ||
        (t.type === "song" &&
          t.tempo !== undefined &&
          (!Number.isInteger(t.tempo) || t.tempo < 40 || t.tempo > 240)) ||
        !Number.isInteger(t.seconds) ||
        t.seconds < 1 ||
        t.seconds > 120 ||
        (t.type === "song" &&
          (t.seconds < 10 || !/^([a-z]{2})$/.test(t.language ?? "en"))) ||
        (t.type === "world" &&
          (scope === undefined || (!project && list[0].type !== "project"))) ||
        (t.type === "project" && i > 0) ||
        (t.type === "song" && !t.lyrics?.trim() && (!model || !inline)),
    );
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (
      inline &&
      localStorage.getItem("creation.mode") !== "Guided" &&
      !restored &&
      !waiting &&
      !invalid &&
      scope !== undefined &&
      list.every((t) => t.type !== "world" && t.type !== "project")
    )
      run.mutate();
    else endVoice?.();
  }, []);
  const stopRun = () => {
    if (cancel.current) return;
    cancel.current = true;
    // Persist an explicit stop before waiting for a slow engine to exit.
    const saved = latestCheckpoint.current;
    if (
      scope !== undefined &&
      !attached &&
      saved?.jobId === jobId &&
      saved.interrupted
    ) {
      const paused = { ...saved, interrupted: false };
      latestCheckpoint.current = paused;
      client.setQueryData(["pending-plan", scope], paused);
      void writeWork(scope, "pending-plan", paused).catch(() =>
        client.invalidateQueries({ queryKey: ["pending-plan", scope] }),
      );
    }
    void stop();
  };
  const stopCreation = () => {
    endVoice?.();
    stopRun();
  };
  if (inline && run.isSuccess) return <p role="status">Saving result…</p>;
  if (inline && run.isPending)
    return (
      <div className="space-y-3">
        {completed.map((r, i) => (
          <div key={i} className="text-sm text-muted">
            {r.images?.[0]?.png ? (
              <img
                className="max-h-60 rounded-lg"
                alt={r.media?.prompt}
                src={"data:image/png;base64," + r.images[0].png}
              />
            ) : (
              <p className="line-clamp-3">✓ {r.content}</p>
            )}
          </div>
        ))}
        <Progress
          key={current}
          task={list[current]}
          frame={draftFrame?.index === current ? draftFrame.png : undefined}
          index={current}
          total={list.length}
          stop={stopCreation}
        />
      </div>
    );
  return (
    <Sheet
      title={list.length > 1 ? "Review plan" : "Generate in chat"}
      description="Variations generate a new performance. By default, images and audio go to local history even in temporary chats. Completed work is kept if you stop."
      close={back}
    >
      <div className="space-y-4 text-sm">
        {inline && run.error && (
          <p role="alert" className="text-ember">
            {String(run.error)}
          </p>
        )}
        {inline &&
          run.error &&
          /install|missing|download/i.test(String(run.error)) && (
            <button
              className={ACTION}
              onClick={() =>
                setup(list[current].type === "image" ? "canvas" : "studio")
              }
            >
              Choose a local{" "}
              {list[current].type === "image" ? "image" : "audio"} model
            </button>
          )}
        {attached && (
          <p>Attached pictures guide this edit and stay out of the queue.</p>
        )}
        {list.some((t) => t.after) && (
          <p>Open {list.find((t) => t.after)?.after} after generation</p>
        )}
        {scope === undefined && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className={CHECKBOX}
              checked={ephemeral}
              disabled={pending || !!completed.length}
              onChange={(e) => forget(e.target.checked)}
            />
            Keep generated images and audio out of history. Save copies before
            leaving this chat.
          </label>
        )}
        {scope !== undefined &&
          list.filter((t) => ["music", "sfx", "song"].includes(t.type)).length >
            1 && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className={CHECKBOX}
                checked={mix}
                disabled={pending}
                onChange={(e) => combine(e.target.checked)}
              />
              Arrange tracks as a Studio soundscape
            </label>
          )}
        {model &&
          list.length < 10 &&
          !pending &&
          !completed.length &&
          !restored &&
          list.every((t) => t.type !== "project" && t.type !== "world") &&
          !list.some((t) => t.expert === "Researcher") && (
            <button
              className={BUTTON}
              onClick={() =>
                set([
                  {
                    type: "text",
                    prompt:
                      "Create a concise shared design brief for " + request,
                    expert: "Dungeon Master",
                    seconds: 1,
                  },
                  ...insertBrief(list).map((t) => ({
                    ...t,
                    expert:
                      (
                        {
                          map: "Cartographer",
                          image: "Artist",
                          text: "Author",
                        } as Record<string, string>
                      )[t.type] ?? "Composer",
                  })),
                  {
                    type: "text",
                    prompt:
                      "Check all results against the brief. Identify gaps and suggest edits.",
                    expert: "Researcher",
                    seconds: 1,
                  },
                ])
              }
            >
              Add specialist brief and review
            </button>
          )}
        {list.map((task, i) => (
          <fieldset
            key={i}
            disabled={pending || i < completed.length}
            className="space-y-2 min-w-0 border-b border-line pb-3"
          >
            <legend className="font-medium text-ember">
              {i + 1} · {task.expert && task.expert + " · "}
              {task.recording
                ? task.recording.edit === "extend"
                  ? "Extend recording · " + (task.recording.extra ?? 15) + " s"
                  : "Isolate " + task.recording.edit
                : task.edit
                  ? task.imageId
                    ? "Edit selected image"
                    : "Edit last image"
                  : task.type}{" "}
              {completed[i]
                ? "✓"
                : run.isPending && i === current
                  ? "· Running…"
                  : ""}
            </legend>
            {task.days && (
              <CampaignReview
                task={task}
                change={(fields) => change(i, fields)}
              />
            )}
            {task.type === "world" && !task.days && (
              <>
                <p title="Existing details are kept. Earlier artwork and sound are linked where available.">
                  Scene Builder · Type | Name | Fact
                </p>
                {task.conflict?.prompt === task.prompt && (
                  <p role="alert">
                    Possible conflict with “{task.conflict.existing}”
                  </p>
                )}
              </>
            )}
            <label className="block">
              Step {i + 1} prompt
              <textarea
                className={LABELED_FIELD}
                value={task.prompt}
                onChange={(e) => change(i, { prompt: e.target.value })}
              />
            </label>
            {!task.recording &&
              ["sfx", "song", "music"].includes(task.type) && (
                <>
                  <div className="flex gap-2">
                    <label className="flex-1">
                      Audio model
                      <select
                        className={LABELED_FIELD}
                        value={
                          task.type === "music" && task.engine === "ace"
                            ? "ace"
                            : task.type
                        }
                        onChange={(e) =>
                          change(i, {
                            type:
                              e.target.value === "ace"
                                ? "music"
                                : (e.target.value as Task["type"]),
                            engine:
                              e.target.value === "ace"
                                ? "ace"
                                : e.target.value === "song"
                                  ? undefined
                                  : "stable",
                            seconds: Math.max(
                              ["song", "ace"].includes(e.target.value) ? 10 : 1,
                              task.seconds,
                            ),
                          })
                        }
                      >
                        <option value="sfx">Stable Audio · SFX</option>
                        <option value="music">Stable Audio · Music</option>
                        <option value="ace">ACE-Step · Instrumental</option>
                        <option value="song">ACE-Step · Vocals</option>
                      </select>
                    </label>
                    <label className="w-24">
                      Seconds
                      <input
                        className={LABELED_FIELD}
                        type="number"
                        min={task.type === "song" ? 10 : 1}
                        max={120}
                        value={task.seconds || ""}
                        onChange={(e) =>
                          change(i, { seconds: Number(e.target.value) })
                        }
                      />
                    </label>
                  </div>
                  <details>
                    <summary className="cursor-pointer">
                      Generation settings
                    </summary>
                    <label className="block">
                      Audio seed
                      <input
                        className={LABELED_FIELD}
                        type="number"
                        placeholder="Random"
                        min={0}
                        max={2147483647}
                        value={task.seed ?? ""}
                        onChange={(e) =>
                          change(i, {
                            seed:
                              e.target.value === ""
                                ? undefined
                                : Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    {task.type === "song" && (
                      <>
                        <label className="block">
                          Tempo (BPM)
                          <input
                            className={LABELED_FIELD}
                            type="number"
                            min={40}
                            max={240}
                            value={task.tempo ?? 110}
                            onChange={(e) =>
                              change(i, { tempo: Number(e.target.value) })
                            }
                          />
                        </label>
                        <label className="block">
                          Musical key
                          <select
                            className={LABELED_FIELD}
                            value={task.key ?? "C major"}
                            onChange={(e) => change(i, { key: e.target.value })}
                          >
                            {["major", "minor"].flatMap((mode) =>
                              Array.from("CDEFGAB", (note) => (
                                <option key={note + mode}>
                                  {note + " " + mode}
                                </option>
                              )),
                            )}
                          </select>
                        </label>
                        <p>
                          Include genre, instruments, mood and voice in your
                          prompt. Use [Verse], [Chorus] and [Bridge] in lyrics.
                        </p>
                      </>
                    )}
                  </details>
                  {task.type === "song" && (
                    <>
                      <label className="block">
                        Lyrics
                        <textarea
                          maxLength={4000}
                          className={LABELED_FIELD}
                          value={task.lyrics ?? ""}
                          onChange={(e) =>
                            change(i, { lyrics: e.target.value })
                          }
                        />
                      </label>
                      <div className="flex gap-3">
                        <label className="flex-1">
                          Language code
                          <input
                            className={LABELED_FIELD}
                            maxLength={2}
                            value={task.language ?? "en"}
                            onChange={(e) =>
                              change(i, {
                                language: e.target.value.toLowerCase(),
                              })
                            }
                          />
                        </label>
                        <button
                          className={
                            BUTTON + " text-ember self-end min-h-control"
                          }
                          disabled={!model}
                          onClick={() => draft.mutate(i)}
                        >
                          Draft lyrics locally
                        </button>
                      </div>
                      <p className="text-muted">
                        Experimental singing. Try 30 seconds. Vocals and words
                        may vary.
                      </p>
                    </>
                  )}
                </>
              )}
            {list.length > 1 && (
              <button
                className={BUTTON}
                disabled={list.some((t) => t.fromStep === i)}
                title={
                  list.some((t) => t.fromStep === i)
                    ? "Remove the steps that use this result first"
                    : undefined
                }
                onClick={() => set(removeStep(list, i))}
              >
                Remove step
              </button>
            )}
          </fieldset>
        ))}
        {((!inline && run.error) || draft.error) && (
          <p role="alert" className="text-danger">
            {String(run.error || draft.error)}
          </p>
        )}
        {linkError && <p role="alert">{linkError}</p>}
        {invalid && !linkError && (
          <p>
            Complete each prompt and song lyrics. Use up to 12 steps, four
            images and one new project at the start.
          </p>
        )}
        <details>
          <summary className="cursor-pointer">Run preferences</summary>
          <label className="block">
            Minimum available memory before each step
            <select
              className={LABELED_FIELD}
              value={reserve}
              onChange={(e) => budget(Number(e.target.value))}
            >
              {[0, 1, 2, 4, 8].map((n) => (
                <option key={n} value={n}>
                  {n ? n + " GiB" : "Off"}
                </option>
              ))}
            </select>
          </label>
          <label className="flex gap-2 items-center">
            <input
              type="checkbox"
              className={CHECKBOX}
              checked={ac}
              onChange={(e) => plug(e.target.checked)}
            />
            Pause between steps on battery
          </label>
          <label className="flex gap-2 items-center">
            <input
              type="checkbox"
              className={CHECKBOX}
              checked={notify}
              onChange={(e) => bell(e.target.checked)}
            />
            Request desktop attention when finished
          </label>
        </details>
        {schedule.error && <p role="alert">{String(schedule.error)}</p>}
        {waiting && (
          <p>Another plan is paused. Queue this one for review after it.</p>
        )}
        <div className="flex flex-wrap gap-4">
          {!pending &&
            !attached &&
            scope !== undefined &&
            !restored &&
            !run.error && (
              <button
                className={BUTTON + " min-h-control"}
                disabled={invalid}
                onClick={() => schedule.mutate()}
              >
                Queue for later
              </button>
            )}
          {!attached &&
            scope !== undefined &&
            !pending &&
            (completed.length > 0 || !!run.error) && (
              <button className={BUTTON + " min-h-control"} onClick={close}>
                Pause and resume later
              </button>
            )}
          {pending && !run.isPending ? (
            <span role="status">Saving…</span>
          ) : pending ? (
            <button className={ACTION} onClick={stopCreation}>
              Stop generation
            </button>
          ) : (
            <>
              <button
                className={ACTION}
                disabled={invalid || waiting}
                onClick={() => run.mutate()}
              >
                {completed.length === list.length
                  ? "Save completed steps"
                  : run.error
                    ? "Retry remaining"
                    : list.length > 1
                      ? "Run plan"
                      : list[0]?.days
                        ? "Advance and save event"
                        : "Generate"}
              </button>
              <button className={BUTTON} onClick={back}>
                {restored && !run.error
                  ? "Leave paused"
                  : completed.length
                    ? "Keep completed steps"
                    : "Cancel"}
              </button>
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}

function Progress({
  task,
  frame,
  index,
  total,
  stop,
}: {
  task: Task;
  frame?: string;
  index: number;
  total: number;
  stop: () => void;
}) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tick = requestAnimationFrame(() => {
      const node = card.current;
      if (!node) return;
      const transcript = node.closest("[data-transcript]");
      // A late preview must not pull the reader back from earlier messages.
      if (
        frame &&
        transcript &&
        node.getBoundingClientRect().top >=
          transcript.getBoundingClientRect().bottom
      )
        return;
      node.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(tick);
  }, [!!frame]);
  const [seconds, set] = useState(0),
    [stopping, halt] = useState(false);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(
      () => set(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  const image = task.type === "image" || task.type === "map";
  const activity = taskPose(task);
  return (
    <div ref={card} className="space-y-2">
      <div
        role="status"
        className={
          "creation-stage grid place-content-center rounded-2xl border border-line bg-gradient-to-br from-raised to-sidebar text-center " +
          (image
            ? task.image?.frame === "wide"
              ? "aspect-[3/2] w-full max-w-[min(32rem,65vh)]"
              : task.image?.frame === "tall"
                ? "aspect-[2/3] w-full max-w-[min(16rem,30vh)]"
                : "aspect-square w-full max-w-[min(24rem,43vh)]"
            : "min-h-32")
        }
      >
        {frame && !stopping && (
          <img
            className="draft-frame"
            alt="Live image draft"
            src={"data:image/png;base64," + frame}
          />
        )}
        <div className="work-scene">
          <Hearth activity={stopping ? "rest" : activity} compact />
        </div>
        <span>
          {stopping
            ? "Stopping…"
            : task.recording
              ? task.recording.edit === "extend"
                ? "Extending song…"
                : "Separating " + task.recording.edit + "…"
              : "Creating " +
                (task.type === "sfx" ? "sound effect" : task.type) +
                "…"}
        </span>
        <span aria-live="off" className="text-muted text-caption">
          {total > 1 && index + 1 + " / " + total + " · "}
          {task.expert && task.expert + " · "}
          {seconds}s
        </span>
      </div>
      <div className="flex items-start gap-4 text-sm">
        <button
          className={BUTTON + " min-h-control"}
          disabled={stopping}
          title="Stop this step and keep completed results"
          onClick={() => {
            halt(true);
            stop();
          }}
        >
          <Square size={14} />
          Stop generation
        </button>
        <details className="flex-1 min-w-0">
          <summary
            className="cursor-pointer min-h-control flex items-center text-ember"
            title="Show the prompt and settings"
          >
            Details
          </summary>
          <p>{task.prompt}</p>
          <p className="text-muted text-caption">
            {[
              task.engine === "ace"
                ? "ACE-Step"
                : task.engine === "stable"
                  ? "Stable Audio"
                  : task.engine?.startsWith("sd")
                    ? "Custom model"
                    : !task.engine && task.edit && task.image?.sourceModel
                      ? "Original checkpoint if available"
                      : (task.engine ?? task.image?.model),
              task.image?.style,
              task.image?.frame,
              task.image?.detail && task.image.detail + " steps",
              ["music", "sfx", "song"].includes(task.type) &&
                task.seconds + "s",
              task.tempo && task.tempo + " BPM",
              task.key,
              task.language,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {task.lyrics && (
            <pre className="whitespace-pre-wrap">{task.lyrics}</pre>
          )}
        </details>
      </div>
    </div>
  );
}

function taskPose(task: Task) {
  const image = task.type === "image" || task.type === "map";
  return task.type === "map"
    ? "map"
    : image
      ? "draw"
      : task.type === "sfx"
        ? "listen"
        : ["music", "song"].includes(task.type)
          ? "music"
          : "write";
}
