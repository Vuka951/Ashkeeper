import { useRef, useState, useEffect } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { AudioLines, Mic, Volume2, Square } from "lucide-react";
import Sheet from "../shared/Sheet";
import { spokenText } from "../../lib/utils/speech";
import { ACTION, BUTTON, CHECKBOX } from "../../lib/constants/styles";
import type { Voice } from "../../lib/queries/useVoice";
import type { Chat } from "../../lib/types/chat";

type Phase =
  "ready" | "starting" | "recording" | "transcribing" | "thinking" | "speaking";
const labels = {
  ready: "Ready",
  starting: "Opening microphone…",
  recording: "Listening…",
  transcribing: "Transcribing…",
  thinking: "Thinking…",
  speaking: "Speaking…",
};
export default function Conversation({
  voice,
  ask,
  stop,
  close,
  setup,
  problem,
}: {
  voice: Voice;
  ask: (words: string) => Promise<Chat | undefined>;
  stop: () => void;
  close: () => void;
  setup: () => void;
  problem: string;
}) {
  const [phase, set] = useState<Phase>("ready");
  const [overlap, setOverlap] = useState(
    localStorage.getItem("voice.overlap") === "yes",
  );
  const [heard, show] = useState("");
  const [reply, answer] = useState("");
  const [error, fail] = useState("");
  const running = useRef(false);
  const current = useRef(phase);
  const latest = useRef(ask);
  latest.current = ask;
  const ready =
    voice.status.data?.whisper &&
    voice.status.data.model &&
    voice.status.data.playback;
  function change(p: Phase) {
    current.current = p;
    set(p);
  }
  function end() {
    if (!running.current) return;
    running.current = false;
    if (current.current === "thinking") stop();
    else voice.cancel();
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) {
        end();
        close();
      }
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      end();
    };
  }, []);
  async function start() {
    if (running.current) return;
    running.current = true;
    fail("");
    voice.clear();
    try {
      let nextReply = "";
      while (running.current) {
        const playback = nextReply;
        nextReply = "";
        change("starting");
        const notify = new Channel<Phase>((p) => {
          if (running.current) change(p);
        });
        const text = await invoke<string | null>("dictate", {
          automatic: true,
          reply: playback
            ? {
                text: playback,
                speed: voice.speed,
                speaker: voice.speaker || null,
              }
            : null,
          lang: voice.lang,
          notify,
        });
        if (!running.current) break;
        if (!text && playback) continue;
        if (!text) break;
        show(text);
        answer("");
        if (/^\s*(end voice chat|stop listening)[.!?]*\s*$/i.test(text)) break;
        change("thinking");
        const chat = await latest.current(text);
        if (!running.current || !chat) break;
        const m = chat.messages.at(-1);
        if (!m?.content || m.stopped) break;
        answer(m.content);
        if (overlap) {
          nextReply = spokenText(m.content);
          continue;
        }
        change("speaking");
        await voice.speak.mutateAsync({
          text: m.content,
          index: chat.messages.length - 1,
        });
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    } catch (e) {
      if (running.current) fail(String(e));
    } finally {
      running.current = false;
      change("ready");
    }
  }
  function leave() {
    end();
    close();
  }
  return (
    <Sheet
      title="Voice chat"
      description="Pause after speaking to send your words to this chat."
      close={leave}
    >
      <div className="space-y-4 text-sm">
        <div role="status" className="flex items-center gap-3 text-ember">
          {phase === "recording" ? (
            <Mic size={22} />
          ) : phase === "speaking" ? (
            <Volume2 size={22} />
          ) : (
            <AudioLines size={22} />
          )}{" "}
          {phase === "speaking" && overlap
            ? "Speaking · Mic on"
            : labels[phase]}
        </div>
        {phase === "ready" && (
          <div>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                className={CHECKBOX}
                checked={overlap}
                onChange={(event) => {
                  const enabled = event.target.checked;
                  setOverlap(enabled);
                  localStorage.setItem("voice.overlap", enabled ? "yes" : "no");
                }}
              />
              Talk over replies
            </label>
            <p className="mt-1 text-caption text-muted">
              The microphone stays on while the Keeper speaks. Use headphones so
              the reply won’t interrupt itself.
            </p>
          </div>
        )}
        {heard && <p className="wrap-anywhere text-muted">{heard}</p>}
        {reply && (
          <p className="max-h-44 overflow-auto wrap-anywhere">{reply}</p>
        )}
        {(error || problem) && (
          <p role="alert" className="text-danger">
            {error || problem}
          </p>
        )}
        {!ready ? (
          <button className={ACTION} onClick={setup}>
            Set up Voice
          </button>
        ) : phase === "ready" ? (
          <button className={ACTION} onClick={start}>
            Start conversation
          </button>
        ) : (
          <div className="flex items-center gap-4">
            <button className={ACTION} onClick={leave}>
              <Square size={15} />
              End
            </button>
            {phase === "speaking" && (
              <button
                className={BUTTON + " text-ember min-h-control"}
                onClick={voice.cancel}
              >
                Interrupt
              </button>
            )}
            {phase === "recording" && (
              <button
                className={BUTTON + " text-ember min-h-control"}
                onClick={voice.finish}
              >
                Send now
              </button>
            )}
          </div>
        )}
        <p className="text-caption text-muted">
          Say “stop listening” during your turn or press Escape to end. Try
          asking for a two-sentence story about a lost key.
        </p>
      </div>
    </Sheet>
  );
}
