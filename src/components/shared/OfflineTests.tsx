import { useEffect, useRef, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { ArrowLeft } from "lucide-react";
import type { Inventory } from "../../lib/utils/setup";
import {
  checks,
  sound,
  testPlan,
  loadResults,
  saveResult,
  type Key,
  type Result,
} from "../../lib/utils/offlineTests";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import Sheet from "./Sheet";
import { TestMark, TestResult, type TestState } from "./TestResult";

const secondary = BUTTON + " min-h-control text-ember";
const features = [...checks, ...sound] as const;
export default function OfflineTests({
  inventory: s,
  back,
  close,
  autoStart,
}: {
  inventory: Inventory;
  back: () => void;
  close: () => void;
  autoStart: boolean;
}) {
  const [history, setHistory] = useState(loadResults);
  const [storageError, warn] = useState(false);
  const [active, setActive] = useState<Key>();
  const [confirm, ask] = useState<"voice" | "playback">();
  const [status, tell] = useState(
    autoStart ? "Starting tests…" : "Choose a feature to test.",
  );
  const [access, permission] = useState(s.device.microphone ?? "Unknown");
  const micAccess = useRef(access);
  const locked = useRef(false),
    stop = useRef(false),
    started = useRef(false);
  const [listening, listen] = useState(false);
  const busy = !!active || !!confirm;
  const panel = useRef<HTMLDivElement>(null);
  const plan = (id: Key) => testPlan(s, id, micAccess.current);
  function updateAccess(value: string) {
    micAccess.current = value;
    permission(value);
  }
  function finish(key: Key, state: Result["state"], detail: string) {
    const row = {
      state,
      detail,
      configuration: plan(key).configuration,
      time: Date.now(),
    };
    if (!saveResult(key, row)) warn(true);
    setHistory((old) => ({ ...old, [key]: row }));
  }
  async function example(key: Key) {
    const { task, source } = plan(key);
    const detail = await invoke<string>("offline_example", { task });
    finish(key, "Passed", source ? source + " · " + detail : detail);
  }
  async function play(key: "voice" | "playback", answer?: string) {
    const { speaker, speed } = plan(key);
    tell("Listen for the test phrase.");
    await invoke("speak", {
      text: answer ? "The answer is " + answer + "." : "Ashkeeper is ready.",
      speaker,
      speed,
    });
    if (stop.current) return;
    ask(key);
    tell(
      answer
        ? "Did you hear “The answer is four”?"
        : "Did you hear “Ashkeeper is ready”?",
    );
    panel.current?.scrollIntoView({ block: "nearest" });
  }
  async function microphone(key: "mic" | "voice") {
    tell("Allow microphone access if asked.");
    const notify = new Channel<string>((phase) => {
      if (phase === "recording") {
        updateAccess("Allowed");
        listen(true);
        if (stop.current)
          void invoke("voice_control", { cancel: true }).catch(() => {});
        tell(
          key === "mic"
            ? "Listening… Say a few words."
            : "Listening… Say “What is two plus two?”",
        );
      } else if (phase === "transcribing") {
        listen(false);
        tell("Checking your words…");
      }
    });
    const question = await invoke<string | null>("offline_mic", {
      transcription: key === "voice",
      notify,
    });
    if (stop.current) return;
    if (key === "mic") {
      finish(key, "Passed", "Received sound.");
      return;
    }
    if (!question) throw Error("No question recognised.");
    tell("Asking the chat model…");
    const answer = await invoke<string>("offline_example", {
      task: { ...plan(key).task, question },
    });
    if (!stop.current) await play(key, answer);
  }
  function heard(yes: boolean) {
    if (!confirm) return;
    finish(
      confirm,
      yes ? "Passed" : "Failed",
      yes
        ? confirm === "voice"
          ? "Answered your spoken question aloud."
          : "You heard the voice."
        : "Check the volume and audio device.",
    );
    ask(undefined);
    tell(yes ? "Playback confirmed." : "Check the output device and retry.");
  }
  async function start(only?: Key) {
    if (locked.current || confirm) return;
    locked.current = true;
    stop.current = false;
    let failed = false;
    try {
      for (const [key, name] of features) {
        if (stop.current) break;
        if (
          only
            ? only !== key
            : key === "mic" || key === "voice" || key === "playback"
        )
          continue;
        if (!plan(key).ready) continue;
        setActive(key);
        tell("Testing " + name + "…");
        try {
          if (key === "mic" || key === "voice") {
            panel.current?.scrollIntoView({ block: "nearest" });
            await microphone(key);
          } else if (key === "playback") await play(key);
          else await example(key);
        } catch (e) {
          if (stop.current) break;
          failed = true;
          if (
            (key === "mic" || key === "voice") &&
            String(e).includes("privacy settings")
          )
            updateAccess("Blocked");
          finish(key, "Failed", String(e));
        }
      }
      if (stop.current) tell("Stopped. Previous results are still available.");
      else if (!only)
        tell(
          "Examples finished. You can test the microphone and speakers separately.",
        );
      else if (failed) tell("Test failed. See the result below.");
      else if (only !== "voice" && only !== "playback") tell("Test passed.");
    } finally {
      listen(false);
      setActive(undefined);
      locked.current = false;
    }
  }
  useEffect(() => {
    if (autoStart && !started.current) {
      started.current = true;
      void start();
    }
  }, []);
  function requestClose() {
    if (!locked.current) {
      close();
      return;
    }
    stop.current = true;
    if (listening)
      void invoke("voice_control", { cancel: true }).catch(() => {});
    tell("Stopping after this test…");
  }
  const rows = features.map(([key, name]) => {
    const check = plan(key),
      saved = history[key];
    const changed = saved && saved.configuration !== check.configuration;
    const state: TestState =
      active === key
        ? "Running"
        : confirm === key
          ? "Confirm"
          : !check.ready
            ? "Skipped"
            : changed
              ? "Retest"
              : (saved?.state ?? "Untested");
    return { key, name, check, saved, state };
  });
  const count = (state: TestState) =>
    rows.filter((r) => r.state === state).length;
  return (
    <Sheet
      wide
      title="Offline tests"
      description="Select a row for details. Live audio tests start only when you choose them."
      close={requestClose}
    >
      <div className="text-sm">
        <div
          ref={panel}
          className="mt-6 sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-raised pb-3 before:absolute before:inset-x-0 before:bottom-full before:h-6 before:bg-raised"
        >
          <div className="min-w-0 flex-1">
            <p
              role="status"
              className={active || confirm ? "font-medium" : "sr-only"}
            >
              {status}
            </p>
            {!active && !confirm && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                {(
                  ["Passed", "Failed", "Retest", "Skipped", "Untested"] as const
                ).map(
                  (state) =>
                    count(state) > 0 && (
                      <span
                        key={state}
                        title={state}
                        className="inline-flex items-center gap-1.5"
                      >
                        <TestMark state={state} size={16} />
                        {count(state)}
                      </span>
                    ),
                )}
              </div>
            )}
          </div>
          {confirm ? (
            <div className="flex items-center gap-4">
              <button className={secondary} onClick={() => heard(false)}>
                No sound
              </button>
              <button className={ACTION} onClick={() => heard(true)}>
                Yes, I heard it
              </button>
            </div>
          ) : active ? (
            <button className={secondary} onClick={requestClose}>
              {listening ? "Stop microphone" : "Stop after this test"}
            </button>
          ) : (
            <div className="flex items-center gap-4">
              <button className={secondary} onClick={back}>
                <ArrowLeft size={16} />
                Back to downloads
              </button>
              <button className={ACTION} onClick={() => start()}>
                Test all
              </button>
            </div>
          )}
          {storageError && (
            <p role="alert" className="w-full text-danger">
              Couldn’t save a result. It’s available until you close this panel.
            </p>
          )}
        </div>
        {rows.map(({ key, name, check, saved, state }) => (
          <div key={key}>
            {key === "mic" && (
              <div className="border-t border-edge py-2">
                <h3 className="font-medium">Microphone access · {access}</h3>
                <p className="mt-1 text-caption text-muted">
                  Mic tests last up to six seconds. For hands-free chat, ask
                  “What is two plus two?” Playback speaks aloud.
                </p>
              </div>
            )}
            <TestResult
              name={name}
              state={state}
              saved={saved}
              disabled={busy || !check.ready}
              onRun={() => start(key)}
              detail={
                !check.ready
                  ? check.detail
                  : state === "Retest"
                    ? "Setup changed since the last test."
                    : (saved?.detail ??
                      (key === "playback"
                        ? "Selected voice"
                        : key === "mic"
                          ? "Default input"
                          : check.detail))
              }
            />
          </div>
        ))}
      </div>
    </Sheet>
  );
}
