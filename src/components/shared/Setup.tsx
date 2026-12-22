import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  MessageSquare,
  Code2,
  BookOpen,
  ScanEye,
  AudioLines,
  Paintbrush,
  Music,
  Zap,
  ChevronRight,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react";
import InstallStatus, { InstallSummary } from "./InstallStatus";
import Sheet from "./Sheet";
import { overviewQuestion } from "../../lib/utils/guide";
import Hearth from "./Hearth";
import OfflineTests from "./OfflineTests";
import { ACTION, BUTTON, CHECKBOX, ROW } from "../../lib/constants/styles";
import {
  type Goal,
  type Step,
  unavailable,
  recommend,
  readiness,
  formatBytes,
} from "../../lib/utils/setup";
import { inspectSetup, installStep } from "../../lib/queries/setup";
const choices = [
  ["chat", "Chat and write", MessageSquare],
  ["code", "Code and debug", Code2],
  ["books", "Ask about documents", BookOpen],
  ["vision", "Understand pictures", ScanEye],
  ["voice", "Talk hands-free", AudioLines],
  ["art", "Draw in Canvas", Paintbrush],
  ["music", "Compose music", Music],
  ["sfx", "Create sound effects", Zap],
] as const;
const starters: { name: string; goals: Goal[]; description: string }[] = [
  {
    name: "Just chat",
    goals: ["chat"],
    description: "Start small with one local chat model",
  },
  {
    name: "Study",
    goals: ["chat", "books", "vision"],
    description: "Chat about documents and pictures",
  },
  {
    name: "Create",
    goals: ["chat", "art", "music"],
    description: "Make images and music from chat",
  },
];
function suggestion(goals: Goal[]) {
  if (goals.includes("art"))
    return "Draw a tiny lantern beside a forest stream at dusk.";
  if (goals.includes("music"))
    return "Make 20 seconds of quiet campfire music with soft guitar.";
  if (goals.includes("sfx"))
    return "Generate a sound effect of fire crackling in a stone hearth.";
  if (goals.includes("books"))
    return "How do I ask questions about my documents in Ashkeeper?";
  if (goals.includes("vision"))
    return "How do I attach a picture in Ashkeeper?";
  if (goals.includes("code"))
    return "Show me how to build a simple timer in Python.";
  if (goals.includes("voice")) return "How do I talk hands-free in Ashkeeper?";
  return overviewQuestion;
}
const tools = [
  ["chat", "Chat, code and text files"],
  ["search", "Library search"],
  ["vision", "Image understanding"],
  ["ocr", "Read text in scans"],
  ["dictation", "Dictation"],
  ["voice", "Hands-free chat"],
  ["art", "Canvas images"],
  ["music", "Studio music"],
  ["sfx", "Studio sound effects"],
] as const;
export default function Setup({
  offline = false,
  onPrompt,
  close,
  select,
}: {
  offline?: boolean;
  onPrompt?: (text: string) => void;
  close: () => void;
  select: (id: string) => void;
}) {
  const [testing, test] = useState<"all" | "results">();
  const client = useQueryClient();
  const inventory = useQuery({
    queryKey: ["setup"],
    queryFn: inspectSetup,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const [picked, set] = useState<Goal[]>(offline ? [] : ["chat"]);
  const [active, run] = useState<Step>();
  const [done, mark] = useState<string[]>([]);
  const [bytes, report] = useState(0);
  const [message, tell] = useState("");
  const [finished, finish] = useState(false);
  const stopping = useRef(false);
  const background = useRef(false);
  const s = inventory.data;
  const rows =
    s && offline
      ? tools.map(([id, label]) => ({
          id,
          label,
          ...readiness(s, id),
        }))
      : [];
  const selected = offline
    ? rows
        .filter((r) => picked.includes(r.id) && !r.blocked && !r.ready)
        .map((r) => r.id)
    : s
      ? picked.filter((id) => !unavailable(s, id))
      : picked;
  const plan = s && recommend(s, selected, offline);
  const missing = rows.filter((r) => !r.ready && !r.blocked);
  const preview =
    offline && s && !selected.length && !finished && !active && missing.length
      ? recommend(
          s,
          missing.map((r) => r.id),
          true,
        )
      : undefined;
  const busy = !!active || inventory.isFetching;
  async function checkAgain() {
    tell("");
    finish(false);
    await inventory.refetch();
  }
  function exit() {
    if (active) {
      stopping.current = true;
      tell("Stopping after the current download.");
      return;
    }
    if (!offline) localStorage.setItem("setup.complete", "yes");
    close();
  }
  async function start() {
    if (!plan || active) return;
    stopping.current = false;
    tell("");
    mark([]);
    let model = plan.chosen;
    let step: Step | undefined;
    let completedAll = false;
    try {
      for (step of plan.missing) {
        if (stopping.current) break;
        report(0);
        run(step);
        model = await installStep(step, model, report);
        const completed = step.id;
        mark((list) => [...list, completed]);
      }
      completedAll = true;
      if (!background.current && model && (!offline || !plan.chosen))
        select(model);
      if (stopping.current) tell("Paused. Completed downloads are saved.");
    } catch (e) {
      tell((step?.name ?? "Setup") + " · " + String(e));
    } finally {
      await Promise.all(
        ["models", "voice", "studio", "canvas", "books", "vision"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      const result = await inventory.refetch();
      if (!stopping.current && result.data && !result.isError && completedAll) {
        if (selected.every((id) => readiness(result.data, id).ready)) {
          finish(true);
          if (offline) set([]);
        } else tell("Some files are still missing. Check the list and retry.");
      }
      run(undefined);
      mark([]);
    }
  }
  const device = s?.device;
  const prompt = suggestion(selected);
  const canTry = finished && !offline && !!onPrompt && !!plan?.chosen;
  if (testing && s)
    return (
      <OfflineTests
        autoStart={testing === "all"}
        inventory={s}
        back={() => {
          test(undefined);
          void checkAgain();
        }}
        close={close}
      />
    );
  return (
    <Sheet
      wide
      title={offline ? "Offline readiness" : "Set up Ashkeeper"}
      description={
        offline
          ? "Select missing features to download their files together."
          : "Choose a starting point or pick your own tools. Downloads wait for you."
      }
      close={exit}
    >
      {!s || inventory.isError ? (
        <div className="space-y-4 text-sm">
          <p role="status">
            {inventory.isError
              ? "Couldn’t check your device."
              : "Checking your device…"}
          </p>
          {inventory.isError && (
            <button className={ACTION} onClick={() => inventory.refetch()}>
              Try again
            </button>
          )}{" "}
          <button className={BUTTON + " min-h-control"} onClick={exit}>
            {offline ? "Done" : "Skip setup"}
          </button>
        </div>
      ) : (
        plan &&
        device && (
          <div className="@container">
            <div className="grid gap-4 text-sm @min-[45rem]:grid-cols-[1fr_1.04fr]">
              {!offline && (
                <div className="flex items-center gap-3 @min-[45rem]:col-span-2">
                  <div aria-hidden="true" className="shrink-0">
                    <Hearth compact activity={active ? "think" : "rest"} />
                  </div>
                  <div className="min-w-0" aria-live="polite">
                    <h3 className="font-display text-xl font-semibold">
                      {finished
                        ? canTry
                          ? "Try this in chat"
                          : "You're all set."
                        : active
                          ? "I’m getting your tools ready."
                          : "What would you like to do?"}
                    </h3>
                    {canTry ? (
                      <button
                        type="button"
                        autoFocus
                        className={ROW + " text-left text-ember! bg-ember/10"}
                        title="Put this suggestion in chat for you to edit"
                        aria-description="Adds a draft to chat. Send when you’re ready."
                        onClick={() => {
                          exit();
                          onPrompt?.(prompt);
                        }}
                      >
                        <ArrowUpRight size={16} className="shrink-0" />
                        {prompt}
                      </button>
                    ) : finished ? (
                      <p className="text-muted">
                        You can add tools later in Settings.
                      </p>
                    ) : active ? (
                      <p className="text-muted">
                        {done.length} of {plan.missing.length} downloads
                        complete
                      </p>
                    ) : (
                      <div
                        role="group"
                        aria-label="Starting points"
                        className="mt-1 flex flex-wrap gap-1"
                      >
                        {starters.map(({ name, goals, description }) => {
                          if (goals.some((goal) => unavailable(s, goal)))
                            return null;
                          return (
                            <button
                              key={name}
                              disabled={busy}
                              type="button"
                              className={
                                BUTTON +
                                " min-h-control border border-line px-3 text-muted hover:bg-hover aria-pressed:bg-ember/10 aria-pressed:border-ember/40 aria-pressed:text-ember"
                              }
                              title={description}
                              aria-description={description}
                              aria-pressed={
                                selected.length === goals.length &&
                                goals.every((goal) => selected.includes(goal))
                              }
                              onClick={() => {
                                tell("");
                                set(goals);
                              }}
                            >
                              {name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
              {offline ? (
                <fieldset disabled={busy} className="min-w-0">
                  <legend className="mb-2 px-2">
                    <InstallSummary
                      installed={rows.filter((r) => r.ready).length}
                      missing={missing.length}
                      unavailable={rows.filter((r) => r.blocked).length}
                    />
                  </legend>
                  {rows.map(({ id, label, detail, ready, blocked }) => {
                    if (ready)
                      return (
                        <details key={id} className="group">
                          <summary className="flex min-h-control cursor-pointer list-none items-center gap-3 rounded-lg px-2 hover:bg-hover [&::-webkit-details-marker]:hidden">
                            <InstallStatus state="Installed" />
                            {label}
                            <ChevronRight
                              aria-hidden="true"
                              size={15}
                              className="ml-auto text-muted group-open:rotate-90"
                            />
                          </summary>
                          <p className="pb-2 pl-10 text-caption text-muted wrap-anywhere">
                            {detail}
                          </p>
                        </details>
                      );
                    return (
                      <label
                        key={id}
                        className={
                          "flex items-center gap-3 rounded-lg px-2 py-1.5 " +
                          (!blocked ? "cursor-pointer hover:bg-hover" : "")
                        }
                      >
                        <InstallStatus
                          state={blocked ? "Unavailable" : "Missing"}
                        />
                        <span className="min-w-0 flex-1 wrap-anywhere">
                          {label}
                          <span className="block text-caption text-muted">
                            {detail}
                          </span>
                        </span>
                        {!blocked && (
                          <input
                            type="checkbox"
                            className={CHECKBOX}
                            aria-label={label}
                            checked={selected.includes(id)}
                            onChange={() => {
                              tell("");
                              finish(false);
                              set(
                                selected.includes(id)
                                  ? selected.filter((v) => v !== id)
                                  : [...selected, id],
                              );
                            }}
                          />
                        )}
                      </label>
                    );
                  })}
                </fieldset>
              ) : (
                <fieldset disabled={busy || finished} className="min-w-0">
                  <legend className="sr-only">What will you use it for?</legend>
                  <div className="grid gap-1 @min-[26rem]:grid-cols-2 @min-[45rem]:grid-cols-1">
                    {choices.map(([id, label, Icon]) => {
                      const why = unavailable(s, id);
                      return (
                        <label
                          key={id}
                          className={
                            "flex min-h-control items-center gap-3 rounded-lg px-2 py-1 " +
                            (why
                              ? "text-muted"
                              : picked.includes(id)
                                ? "cursor-pointer bg-ember/10"
                                : "cursor-pointer hover:bg-hover")
                          }
                        >
                          <Icon
                            size={17}
                            className={
                              picked.includes(id) && !why
                                ? "text-ember"
                                : "text-muted"
                            }
                          />
                          <span className="flex-1">
                            {label}
                            {why && (
                              <span className="block text-caption">{why}</span>
                            )}
                          </span>
                          <input
                            className={CHECKBOX}
                            type="checkbox"
                            disabled={!!why}
                            checked={!why && picked.includes(id)}
                            onChange={() => {
                              tell("");
                              set((p) =>
                                p.includes(id)
                                  ? p.filter((v) => v !== id)
                                  : [...p, id],
                              );
                            }}
                          />
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
              <div className="flex min-w-0 flex-col gap-3 self-start rounded-xl bg-sidebar p-4 wrap-anywhere">
                <div className="flex items-center gap-3">
                  {offline && (
                    <img src="/keeper.png" alt="" className="size-10" />
                  )}
                  <div>
                    <h3 className="font-medium">{device.cpu || device.arch}</h3>
                    <p className="text-caption text-muted">
                      {device.ram
                        ? Math.round(device.ram / 2 ** 30) + " GB RAM"
                        : "Memory unknown"}
                      {device.free !== null &&
                        " · " + formatBytes(device.free) + " free"}
                    </p>
                  </div>
                </div>
                <div className="border-t border-edge pt-3">
                  <h3 className="font-medium">
                    {finished
                      ? "Ready to use"
                      : active
                        ? "Setting up…"
                        : offline
                          ? preview
                            ? "All missing files"
                            : selected.length
                              ? "Selected downloads"
                              : "Downloads"
                          : "Recommended for you"}
                  </h3>
                  {!offline && !finished && plan.reason && (
                    <p className="mt-1 text-caption text-muted">
                      {plan.reason}
                    </p>
                  )}
                  {!preview && !plan.steps.length && (
                    <p className="text-muted">
                      {offline
                        ? finished
                          ? "Your selected features are ready offline."
                          : rows.some((r) => r.blocked)
                            ? "No files available to download."
                            : "No downloads needed."
                        : "Pick at least one activity to get started."}
                    </p>
                  )}
                  {(offline ? (preview ?? plan).missing : plan.steps).map(
                    (t) => (
                      <div
                        key={t.id}
                        className="mt-2 flex items-center justify-between gap-2"
                      >
                        <InstallStatus
                          state={
                            t.installed || done.includes(t.id)
                              ? "Installed"
                              : active?.id === t.id
                                ? "Downloading"
                                : "Missing"
                          }
                        />
                        <span
                          className="min-w-0 flex-1 wrap-anywhere"
                          title={t.name}
                        >
                          {t.name}
                        </span>
                        <span className="shrink-0 text-caption text-muted">
                          {t.bytes ? formatBytes(t.bytes) : "Runtime"}
                        </span>
                      </div>
                    ),
                  )}
                </div>
                {!offline &&
                  picked.includes("voice") &&
                  !plan.voicePack &&
                  !unavailable(s, "voice") && (
                    <p className="text-caption text-muted">
                      Replies use your system voice.
                    </p>
                  )}
                {offline && (
                  <p className="text-caption text-muted">
                    Microphone access · {device.microphone ?? "Unknown"}
                  </p>
                )}
                {plan.extras && (
                  <p className="text-caption text-muted">
                    Audio setup includes extra tools. Allow{" "}
                    {formatBytes(plan.space)} free for setup.
                    {device.os === "linux" && plan.voicePack
                      ? " Linux also needs PortAudio."
                      : ""}
                  </p>
                )}
                {device.ram > 0 && device.ram < 7 * 2 ** 30 && (
                  <p className="text-caption text-ember">
                    Below 8 GB, larger tasks may run slowly. Start with chat
                    alone.
                  </p>
                )}
                {plan.tooLarge && (
                  <p role="alert" className="text-danger">
                    Allow {formatBytes(plan.space)} of free space. Choose fewer
                    tools or free up space.
                  </p>
                )}
                {active && (
                  <div role="status">
                    {active.name} · {bytes ? formatBytes(bytes) : "Installing…"}
                    <progress
                      className="mt-2 block w-full accent-ember"
                      value={bytes || undefined}
                      max={active.bytes}
                    />
                  </div>
                )}
                {message && (
                  <p role="alert" className="wrap-anywhere text-ember">
                    {message}
                  </p>
                )}
              </div>
              <div className="sticky bottom-0 after:absolute after:inset-x-0 after:top-full after:h-6 after:bg-raised flex flex-wrap items-center justify-between gap-2 bg-raised py-2 @min-[45rem]:col-span-2">
                {offline && !active && (
                  <button
                    className={BUTTON + " min-h-control text-ember"}
                    disabled={busy}
                    onClick={checkAgain}
                  >
                    <RefreshCw size={15} />
                    {busy ? "Checking…" : "Check again"}
                  </button>
                )}
                {offline && !active && (
                  <button
                    className={BUTTON + " min-h-control text-ember"}
                    disabled={busy}
                    onClick={() => test("results")}
                  >
                    Tests &amp; results
                  </button>
                )}
                {offline && !active && (
                  <button
                    className={BUTTON + " min-h-control text-ember"}
                    disabled={busy}
                    onClick={async () => {
                      const result = await inventory.refetch();
                      if (result.data && !result.isError) test("all");
                    }}
                  >
                    Test all
                  </button>
                )}
                {active && (
                  <button
                    className={ACTION}
                    onClick={() => {
                      background.current = true;
                      if (!offline)
                        localStorage.setItem("setup.complete", "yes");
                      close();
                    }}
                  >
                    Run in background
                  </button>
                )}
                {((!offline && !finished) || (offline && active)) && (
                  <button
                    className={BUTTON + " min-h-control text-muted"}
                    onClick={exit}
                  >
                    {active ? "Stop after this item" : "Skip setup"}
                  </button>
                )}
                {!active && (
                  <button
                    className={ACTION}
                    disabled={
                      busy ||
                      (!finished &&
                        ((!offline && !plan.steps.length) || plan.tooLarge))
                    }
                    onClick={
                      finished || (offline && !selected.length) ? exit : start
                    }
                  >
                    {offline && !selected.length
                      ? "Done"
                      : finished
                        ? "Open Ashkeeper"
                        : plan.total
                          ? (message ? "Retry · " : "Download · ") +
                            formatBytes(plan.total) +
                            (plan.extras ? " + tools" : "") +
                            " · " +
                            plan.missing.length +
                            (plan.missing.length === 1 ? " item" : " items")
                          : offline
                            ? "Install tools"
                            : "Continue"}
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      )}
    </Sheet>
  );
}
