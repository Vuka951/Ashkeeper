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
} from "lucide-react";
import Sheet from "./Sheet";
import { ACTION, BUTTON, CHECKBOX } from "../../lib/constants/styles";
import {
  type Goal,
  type Step,
  unavailable,
  recommend,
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
export default function Setup({
  close,
  select,
}: {
  close: () => void;
  select: (id: string) => void;
}) {
  const client = useQueryClient();
  const inventory = useQuery({
    queryKey: ["setup"],
    queryFn: inspectSetup,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const [picked, set] = useState<Goal[]>(["chat"]);
  const [active, run] = useState<Step>();
  const [done, mark] = useState<string[]>([]);
  const [bytes, report] = useState(0);
  const [message, tell] = useState("");
  const [finished, finish] = useState(false);
  const stopping = useRef(false);
  const s = inventory.data;
  const plan = s && recommend(s, picked);
  function exit() {
    if (active) {
      stopping.current = true;
      tell("Stopping after the current download.");
      return;
    }
    localStorage.setItem("setup.complete", "yes");
    close();
  }
  async function start() {
    if (!plan || active) return;
    stopping.current = false;
    tell("");
    mark([]);
    let model = plan.chosen;
    let step: Step | undefined;
    try {
      for (step of plan.missing) {
        if (stopping.current) break;
        report(0);
        run(step);
        model = await installStep(step, model, report);
        const completed = step.id;
        mark((list) => [...list, completed]);
      }
      if (model) select(model);
      if (!stopping.current) finish(true);
      else tell("Paused. Completed downloads are saved.");
    } catch (e) {
      tell((step?.name ?? "Setup") + " · " + String(e));
    } finally {
      await Promise.all(
        ["models", "voice", "studio", "canvas", "books", "vision"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      await inventory.refetch();
      run(undefined);
      mark([]);
    }
  }
  const device = s?.device;
  return (
    <Sheet
      wide
      title="Set up Ashkeeper"
      description="Choose what you’d like to do offline. You can change your choices later in Settings."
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
            Skip setup
          </button>
        </div>
      ) : (
        plan &&
        device && (
          <div className="grid gap-5 text-sm md:grid-cols-[1fr_1.04fr]">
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
                      : "Recommended for you"}
                </h3>
                {plan.reason && (
                  <p className="mt-1 text-caption text-muted">{plan.reason}</p>
                )}
                {!plan.steps.length && (
                  <p className="text-muted">
                    Select an activity to see its downloads.
                  </p>
                )}
                {plan.steps.map((t) => (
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
                      ) : (
                        formatBytes(t.bytes)
                      )}
                    </span>
                  </div>
                ))}
              </div>
              {picked.includes("voice") &&
                !plan.voicePack &&
                !unavailable(s, "voice") && (
                  <p className="text-caption text-muted">
                    Replies use your system voice.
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
            <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 bg-raised py-2 md:col-span-2">
              {!finished && (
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
                  disabled={!finished && (!plan.steps.length || plan.tooLarge)}
                  onClick={finished ? exit : start}
                >
                  {finished
                    ? "Open Ashkeeper"
                    : plan.total
                      ? (message ? "Retry · " : "Download · ") +
                        formatBytes(plan.total) +
                        (plan.extras ? " + tools" : "")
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
