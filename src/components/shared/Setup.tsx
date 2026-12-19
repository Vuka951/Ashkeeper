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
  Check,
  Mic,
  ScanText,
  RefreshCw,
} from "lucide-react";
import Sheet from "./Sheet";
import OfflineTests from "./OfflineTests";
import { ACTION, BUTTON, CHECKBOX } from "../../lib/constants/styles";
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
const tools = [
  ["chat", "Chat, code and text files", MessageSquare],
  ["search", "Library search", BookOpen],
  ["vision", "Image understanding", ScanEye],
  ["ocr", "Read text in scans", ScanText],
  ["dictation", "Dictation", Mic],
  ["voice", "Hands-free chat", AudioLines],
  ["art", "Canvas images", Paintbrush],
  ["music", "Studio music", Music],
  ["sfx", "Studio sound effects", Zap],
] as const;
export default function Setup({
  offline = false,
  close,
  select,
}: {
  offline?: boolean;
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
  const s = inventory.data;
  const rows =
    s && offline
      ? tools.map(([id, label, Icon]) => ({
          id,
          label,
          Icon,
          ...readiness(s, id),
        }))
      : [];
  const selected = offline
    ? rows
        .filter((r) => picked.includes(r.id) && !r.blocked && !r.ready)
        .map((r) => r.id)
    : picked;
  const plan = s && recommend(s, selected, offline);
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
      if (model && (!offline || !plan.chosen)) select(model);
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
          ? "This check looks for local models and engines. Select the features you need before you disconnect."
          : "Choose what you’d like to do offline. You can change your choices later in Settings."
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
          <div className="grid gap-5 text-sm md:grid-cols-[1fr_1.04fr]">
            {offline ? (
              <fieldset disabled={busy} className="min-w-0">
                <legend className="mb-1 font-medium" role="status">
                  {rows.filter((r) => r.ready).length} of {rows.length}{" "}
                  installed
                </legend>
                {rows.map(({ id, label, Icon, detail, ready, blocked }) => {
                  const canGet = !ready && !blocked;
                  return (
                    <label
                      key={id}
                      className={
                        "flex items-center gap-3 rounded-lg px-2 py-1.5 " +
                        (canGet ? "cursor-pointer hover:bg-hover" : "")
                      }
                    >
                      <Icon size={17} className="shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        {label}
                        <span className="block text-caption text-muted">
                          {detail}
                        </span>
                      </span>
                      {canGet ? (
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
                      ) : (
                        <span
                          className={
                            "text-caption " +
                            (ready ? "text-ember" : "text-muted")
                          }
                        >
                          {ready ? "Installed" : "Unavailable"}
                        </span>
                      )}
                    </label>
                  );
                })}
              </fieldset>
            ) : (
              <fieldset disabled={!!active || finished} className="min-w-0">
                <legend className="mb-2 font-medium">
                  What will you use it for?
                </legend>
                <div className="grid min-[500px]:grid-cols-2 md:grid-cols-1">
                  {choices.map(([id, label, Icon]) => {
                    const why = unavailable(s, id);
                    return (
                      <label
                        key={id}
                        className={
                          "flex min-h-control items-center gap-3 rounded-lg px-2 py-1 " +
                          (why ? "text-muted" : "cursor-pointer hover:bg-hover")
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
            <div className="flex flex-col gap-3 rounded-xl bg-sidebar p-4">
              <div className="flex items-center gap-3">
                <img src="/keeper.png" alt="" className="size-10" />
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
                        ? "Missing downloads"
                        : "Recommended for you"}
                </h3>
                {!offline && plan.reason && (
                  <p className="mt-1 text-caption text-muted">{plan.reason}</p>
                )}
                {!plan.steps.length && (
                  <p className="text-muted">
                    {offline
                      ? finished
                        ? "Your selected features are ready offline."
                        : rows.some((r) => !r.ready && !r.blocked)
                          ? "Tick a feature to see its files and download size. Shared files count once."
                          : "No downloads needed."
                      : "Select an activity to see its downloads."}
                  </p>
                )}
                {(offline ? plan.missing : plan.steps).map((t) => (
                  <div
                    key={t.id}
                    className="mt-2 flex items-center justify-between gap-2"
                  >
                    <span>{t.name}</span>
                    <span className="shrink-0 text-caption text-muted">
                      {t.installed || done.includes(t.id) ? (
                        <span className="flex items-center gap-1 text-ember">
                          <Check size={14} />
                          Installed
                        </span>
                      ) : t.bytes ? (
                        formatBytes(t.bytes)
                      ) : (
                        "Runtime"
                      )}
                    </span>
                  </div>
                ))}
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
                  <br />
                  Open Tests &amp; results to check one feature or review the
                  last run. Test all runs the local examples in sequence.
                </p>
              )}
              {plan.extras && (
                <p className="text-caption text-muted">
                  Audio tools install automatically. Allow{" "}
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
            <div className="sticky bottom-0 after:absolute after:inset-x-0 after:top-full after:h-6 after:bg-raised flex flex-wrap items-center justify-between gap-2 bg-raised py-2 md:col-span-2">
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
                          (plan.extras ? " + tools" : "")
                        : offline
                          ? "Install tools"
                          : "Continue"}
                </button>
              )}
            </div>
          </div>
        )
      )}
    </Sheet>
  );
}
