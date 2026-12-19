import { useEffect, useRef, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { Mic, Volume2 } from "lucide-react";
import { readiness, recommend, type Inventory } from "../../lib/utils/setup";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import Sheet from "./Sheet";
import { label as modelLabel } from "../../lib/utils/models";

const checks = [
  ["chat", "Chat"],
  ["search", "Library search"],
  ["vision", "Image understanding"],
  ["ocr", "Text recognition"],
  ["dictation", "Dictation"],
  ["art", "Canvas"],
  ["music", "Studio music"],
  ["sfx", "Studio effects"],
] as const;
const sound = [
  ["mic", "Microphone"],
  ["voice", "Hands-free chat"],
  ["playback", "Voice playback"],
] as const;
type Key = (typeof checks)[number][0] | (typeof sound)[number][0];
type State =
  "Passed" | "Failed" | "Skipped" | "Waiting" | "Running" | "Confirm";
type Result = { state: State; detail: string };
const secondary = BUTTON + " min-h-control text-ember";
export default function OfflineTests({
  inventory: s,
  back,
  close,
}: {
  inventory: Inventory;
  back: () => void;
  close: () => void;
}) {
  const [results, set] = useState<Partial<Record<Key, Result>>>({});
  const recording = useRef(false);
  const [busy, run] = useState(true);
  const [status, tell] = useState("Starting tests…");
  const started = useRef(false),
    stop = useRef(false);
  const [confirm, ask] = useState(false);
  const [spoken, reply] = useState(false);
  const [access, permission] = useState(s.device.microphone ?? "Unknown");
  const chatModel =
    s.models.find((m) => m.id === localStorage.getItem("model")) ?? s.models[0];
  const available = (key: Key) =>
    key === "mic"
      ? true
      : key === "playback"
        ? s.voice.playback
        : readiness(s, key).ready;
  function result(key: Key, state: State, detail: string) {
    set((old) => ({ ...old, [key]: { state, detail } }));
  }
  async function automatic() {
    for (const [id, name] of checks) {
      if (stop.current) {
        result(id, "Skipped", "Stopped before this test.");
        continue;
      }
      const check = readiness(s, id);
      if (!check.ready) {
        result(id, "Skipped", check.detail);
        continue;
      }
      const plan = recommend(s, [id], true);
      const model =
        id === "chat" ||
        (id === "vision" && chatModel && s.vision[chatModel.id]?.installed)
          ? chatModel
          : s.models.find((m) => m.id === plan.chosen);
      const source = model
        ? modelLabel(model.name)
        : id === "art"
          ? check.detail
          : "";
      tell("Testing " + name + "…");
      result(id, "Running", source || check.detail);
      const checkpoint = s.canvas.checkpoints?.[0]?.id;
      const task =
        id === "art"
          ? {
              id,
              checkpoint,
              variant: checkpoint ? "dreamshaper" : plan.steps[0].id,
            }
          : { id, model: model?.id };
      try {
        const detail = await invoke<string>("offline_example", { task });
        result(id, "Passed", source ? source + " · " + detail : detail);
      } catch (e) {
        result(id, "Failed", source ? source + " · " + String(e) : String(e));
      }
    }
    tell(
      stop.current
        ? "Stopped. You can still check audio."
        : "Local examples finished. Check your microphone and speakers below.",
    );
    run(false);
  }
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      void automatic();
    }
  }, []);
  function requestClose() {
    if (!busy) {
      close();
      return;
    }
    stop.current = true;
    if (recording.current)
      void invoke("voice_control", { cancel: true }).catch(() => {});
    tell("Stopping after this test…");
  }
  async function playback(answer = "") {
    run(true);
    ask(false);
    reply(!!answer);
    result("playback", "Running", "Playing the selected voice…");
    tell("Listen for the test phrase.");
    try {
      await invoke("speak", {
        text: answer ? "The answer is " + answer + "." : "Ashkeeper is ready.",
        speaker: localStorage.getItem("voice.speaker") || null,
        speed: Number(localStorage.getItem("voice.speed")) || 180,
      });
      ask(true);
      result("playback", "Confirm", "Did you hear the voice?");
      if (answer)
        result("voice", "Confirm", "Waiting for playback confirmation.");
      tell(
        answer
          ? "Did you hear “The answer is four”?"
          : "Did you hear “Ashkeeper is ready”?",
      );
    } catch (e) {
      result("playback", "Failed", String(e));
      if (answer) result("voice", "Failed", "Couldn’t play the answer.");
      tell("Check your voice selection and sound output.");
    } finally {
      run(false);
    }
  }
  async function microphone() {
    run(true);
    ask(false);
    reply(false);
    stop.current = false;
    const transcription = available("dictation");
    result("mic", "Running", "Checking access…");

    if (available("voice"))
      result("voice", "Waiting", "Waiting for dictation.");
    tell("Allow microphone access if asked.");
    let captured = false;
    const notify = new Channel<string>((phase) => {
      if (phase === "recording") {
        recording.current = true;
        if (stop.current)
          void invoke("voice_control", { cancel: true }).catch(() => {});
        permission("Allowed");
        tell("Listening… Say “What is two plus two?”");
      }
      if (phase === "transcribing") {
        captured = true;
        result("mic", "Passed", "Received sound.");
        tell("Checking your words…");
      }
    });
    try {
      const question = await invoke<string | null>("offline_mic", {
        transcription,
        notify,
      });
      recording.current = false;
      result("mic", "Passed", "Received sound.");
      if (question) result("mic", "Passed", "Recognised your question.");
      if (question && available("voice") && !stop.current) {
        tell("Asking the chat model…");
        result("voice", "Running", "Checking the reply…");
        try {
          const answer = await invoke<string>("offline_example", {
            task: {
              id: "voice",
              model: chatModel?.id,
              question,
            },
          });
          if (!stop.current) {
            await playback(answer);
            return;
          }
        } catch (e) {
          result("voice", "Failed", String(e));
          tell("The spoken question didn’t get the expected answer.");
          return;
        }
      }
      if (stop.current && available("voice"))
        result("voice", "Skipped", "Stopped before playback.");
      tell("Microphone check finished.");
    } catch (e) {
      recording.current = false;
      if (!captured) {
        result("mic", "Failed", String(e));
        if (String(e).includes("privacy settings")) permission("Blocked");
      }
      if (captured) result("mic", "Passed", "Received sound. " + String(e));
      if (available("voice"))
        result("voice", "Skipped", "Needs a recognised question.");
      tell("Check your input and try again.");
    } finally {
      run(false);
    }
  }
  function heard(yes: boolean) {
    const state = yes ? "Passed" : "Failed";
    result(
      "playback",
      state,
      yes ? "You heard the voice." : "Check the volume and audio device.",
    );
    if (spoken)
      result(
        "voice",
        state,
        yes
          ? "Answered your spoken question aloud."
          : "The answer wasn’t audible.",
      );
    ask(false);
    tell(yes ? "Playback confirmed." : "Check the output device and retry.");
  }
  const passed = Object.values(results).filter(
    (r) => r.state === "Passed",
  ).length;
  return (
    <Sheet
      wide
      title="Offline tests"
      description="Examples run one at a time and can take a few minutes. Missing tools are skipped. Test files and replies aren’t saved."
      close={requestClose}
    >
      <div className="grid gap-5 text-sm md:grid-cols-2">
        <div>
          <h3 className="mb-2 font-medium">
            {passed} passed ·{" "}
            {Object.values(results).filter((r) => r.state === "Failed").length}{" "}
            failed ·{" "}
            {
              [...checks, ...sound].filter(
                ([id]) =>
                  results[id]?.state === "Skipped" ||
                  (!results[id] && !available(id)),
              ).length
            }{" "}
            skipped
          </h3>
          {[...checks, ...sound].map(([key, label]) => {
            const row =
              results[key] ??
              (available(key)
                ? { state: "Waiting", detail: "" }
                : {
                    state: "Skipped",
                    detail:
                      key === "playback"
                        ? "No local voice available."
                        : key === "mic"
                          ? ""
                          : readiness(s, key).detail,
                  });
            return (
              <div
                key={key}
                className="flex items-start justify-between gap-3 border-t border-edge py-1.5"
              >
                <span className="min-w-0 wrap-anywhere">
                  {label}
                  <span className="block text-caption text-muted">
                    {row.detail}
                  </span>
                </span>
                <span
                  className={
                    "text-caption " +
                    (row.state === "Failed"
                      ? "text-danger"
                      : row.state === "Passed"
                        ? "text-ember"
                        : "text-muted")
                  }
                >
                  {row.state}
                </span>
              </div>
            );
          })}
        </div>
        <div className="flex flex-col gap-3 self-start rounded-xl bg-sidebar p-4 max-md:row-start-1">
          <p role="status" className="font-medium">
            {status}
          </p>
          <p className="text-caption text-muted">
            Microphone access · {access}
          </p>
          {confirm ? (
            <div className="flex gap-4">
              <button className={ACTION} onClick={() => heard(true)}>
                Yes, I heard it
              </button>
              <button className={secondary} onClick={() => heard(false)}>
                No sound
              </button>
            </div>
          ) : (
            <>
              <p className="text-muted">
                When you start the mic test, say “What is two plus two?” in
                English. Listening stops after a pause or six seconds. If voice
                chat is installed, you’ll hear the answer.
              </p>
              <button disabled={busy} className={ACTION} onClick={microphone}>
                <Mic size={16} />
                Test microphone
              </button>
              <button
                disabled={busy || !s.voice.playback}
                className={secondary}
                onClick={() => playback()}
              >
                <Volume2 size={16} />
                Test playback
              </button>
            </>
          )}
          <button className={secondary} onClick={busy ? requestClose : back}>
            {busy
              ? recording.current
                ? "Stop microphone"
                : "Stop after this test"
              : "Back to downloads"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
