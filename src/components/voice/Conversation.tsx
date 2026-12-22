import Hearth from "../shared/Hearth";
import { useRef, useState, useEffect } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { AudioLines, Mic, Volume2, Square } from "lucide-react";
import Sheet from "../shared/Sheet";
import { speechFlow } from "../../lib/utils/speechFlow";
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
  ask: (
    words: string,
    onToken: (chunk: string) => void,
  ) => Promise<Chat | undefined>;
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
  const generating = useRef(false);
  const cut = useRef<() => void>(() => {});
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
    if (generating.current) stop();
    voice.cancel();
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
    const session = crypto.randomUUID();
    const warm = voice.speaker.startsWith("kokoro:");
    const listen = (stream?: string) => {
      const notify = new Channel<Phase>((p) => {
        if (!running.current) return;
        if (warm && stream && p === "recording")
          void invoke("voice_session", { session, open: true }).catch(() => {});
        if (
          stream &&
          p === "recording" &&
          current.current === "speaking" &&
          generating.current
        )
          cut.current();
        change(p);
      });
      return invoke<string | null>("dictate", {
        automatic: true,
        lang: voice.lang,
        notify,
        reply: stream
          ? {
              stream,
              text: "",
              speed: voice.speed,
              speaker: voice.speaker || null,
            }
          : null,
      });
    };
    try {
      let captured: string | null = null;
      while (running.current) {
        if (!captured) change("starting");
        if (warm && current.current === "starting")
          await invoke("voice_session", { session, open: true });
        if (!running.current) break;
        const text: string | null = captured || (await listen());
        captured = null;
        if (!running.current || !text) break;
        show(text);
        answer("");
        if (/^\s*(end voice chat|stop listening)[.!?]*\s*$/i.test(text)) break;
        change("thinking");
        let content = "";
        let playbackError: unknown;
        let interrupted = false;
        const flow = speechFlow(
          async (stream) => {
            if (!running.current) return;
            change("speaking");
            if (overlap) captured = await listen(stream);
            else await voice.speak.mutateAsync({ stream, text: "", index: -1 });
          },
          (err) => {
            playbackError = err;
          },
        );
        const interruptGeneration = () => {
          interrupted = true;
          if (generating.current) stop();
        };
        cut.current = interruptGeneration;
        generating.current = true;
        try {
          const chat = await latest.current(text, (chunk) => {
            if (!running.current || interrupted) return;
            content += chunk;
            answer(content);
            flow.push(chunk);
          });
          generating.current = false;
          if (!chat && !interrupted) {
            voice.cancel();
            await flow.finish(true);
            break;
          }
        } catch (e) {
          voice.cancel();
          await flow.finish(true);
          throw e;
        }
        await flow.finish(!running.current || interrupted);
        if (playbackError) throw playbackError;
        if (!overlap) await new Promise((resolve) => setTimeout(resolve, 300));
      }
    } catch (e) {
      if (running.current) fail(String(e));
    } finally {
      generating.current = false;
      if (warm)
        void invoke("voice_session", { session, open: false }).catch(() => {});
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
        <div className="work-scene">
          <Hearth
            compact
            activity={
              phase === "ready"
                ? "rest"
                : phase === "recording"
                  ? "listen"
                  : phase === "speaking"
                    ? "speak"
                    : "think"
            }
          />
        </div>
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
                onClick={() => {
                  cut.current();
                  voice.cancel();
                }}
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
