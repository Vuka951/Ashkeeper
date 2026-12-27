import { voiceMode, type VoiceMode } from "../../lib/utils/voiceMode";
import { reviewVoiceTurn } from "../../lib/utils/reviewVoiceTurn";
import { useTranscriptReview } from "../../lib/queries/useTranscriptReview";
import TranscriptEditor from "./TranscriptEditor";
import Hearth, { type Activity } from "../shared/Hearth";
import { useRef, useState, useEffect } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { AudioLines, Mic, Volume2, Square, X } from "lucide-react";
import Sheet from "../shared/Sheet";
import { speechFlow } from "../../lib/utils/speechFlow";
import {
  ACTION,
  BUTTON,
  CHECKBOX,
  ICON,
  LABELED_FIELD,
} from "../../lib/constants/styles";
import type { Voice } from "../../lib/queries/useVoice";
import type { Chat } from "../../lib/types/chat";
import {
  voiceCommand,
  voiceRecovery,
  replaySpeed,
} from "../../lib/utils/speech";
export type VoiceTurn = {
  onToken: (chunk: string) => void;
  release: () => void;
  pause?: (until: Promise<boolean>) => void;
};

type Phase =
  | "ready"
  | "working"
  | "starting"
  | "recording"
  | "transcribing"
  | "review"
  | "thinking"
  | "speaking";
const labels = {
  ready: "Ready",
  working: "Creating · Mic off",
  starting: "Opening microphone…",
  recording: "Listening…",
  transcribing: "Transcribing…",
  review: "Review · Mic off",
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
  inline = false,
  allowFollowup = false,
  onActivity,
}: {
  inline?: boolean;
  allowFollowup?: boolean;
  onActivity?: (pose: Activity | null) => void;
  voice: Voice;
  ask: (
    words: string,
    speech: VoiceTurn,
  ) => Promise<Chat | "clarifying" | undefined>;
  stop: () => void;
  close: () => void;
  setup: () => void;
  problem: string;
}) {
  const [phase, set] = useState<Phase>("ready");
  const [mode, chooseMode] = useState<VoiceMode>("continuous");
  const [canOverlap, setOverlap] = useState(
    localStorage.getItem("voice.overlap") === "yes",
  );
  const [reviewFirst, reviewTurns] = useState(false);
  const { review, inspect, discard } = useTranscriptReview();
  const [continuous, keepListening] = useState(false);
  const closeLatest = useRef(close);
  closeLatest.current = close;
  const [heard, show] = useState("");
  const [reply, answer] = useState("");
  const [error, fail] = useState("");
  const running = useRef(false);
  const current = useRef(phase);
  const generating = useRef(false);
  const cut = useRef<() => void>(() => {});
  const latest = useRef(ask);
  latest.current = ask;
  const ready = voice.status.data?.whisper && voice.status.data.model;
  const { active, single, read, overlap, followup } = voiceMode(
    mode,
    !!voice.status.data?.playback,
    canOverlap,
    continuous,
  );
  const pose: Activity =
    phase === "ready"
      ? "rest"
      : phase === "recording"
        ? "listen"
        : phase === "speaking"
          ? "speak"
          : "think";
  useEffect(() => {
    onActivity?.(phase === "working" ? null : pose);
  }, [onActivity, pose, phase]);
  useEffect(() => () => onActivity?.(null), [onActivity]);
  function change(p: Phase) {
    current.current = p;
    set(p);
  }
  function end() {
    if (!running.current) return;
    running.current = false;
    discard();
    if (generating.current) stop();
    if (current.current !== "working") voice.cancel();
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) leave();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        leave();
      }
    }
    window.addEventListener("voice-lock", leave);
    window.addEventListener("pagehide", leave);
    window.addEventListener("blur", loseFocus);
    function loseFocus() {
      if (running.current) leave();
    }
    if (inline) document.addEventListener("keydown", escape);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("voice-lock", leave);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("blur", loseFocus);
      document.removeEventListener("visibilitychange", hide);
      document.removeEventListener("keydown", escape);
      end();
    };
  }, []);
  async function start() {
    if (running.current) return;
    running.current = true;
    fail("");
    voice.clear();
    const session = crypto.randomUUID();
    const warm = read && voice.speaker.startsWith("kokoro:");
    let recording = 0;
    const listen = async (stream?: string, rate = voice.speed) => {
      const turn = ++recording;
      const notify = new Channel<Phase>((p) => {
        if (!running.current || turn !== recording) return;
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
      try {
        return await invoke<string | null>("dictate", {
          automatic: true,
          lang: voice.lang,
          notify,
          reply: stream
            ? {
                stream,
                text: "",
                speed: rate,
                speaker: voice.speaker || null,
              }
            : null,
        });
      } finally {
        recording++;
      }
    };
    try {
      let captured: string | null = null;
      // Session-local only. Never fetch history or dispatch a tool to replay speech.
      let previous = "";
      while (running.current) {
        if (!captured) change("starting");
        if (warm && current.current === "starting")
          await invoke("voice_session", { session, open: true });
        if (!running.current) break;
        const heard: string | null = captured || (await listen());
        captured = null;
        if (!running.current || !heard) break;
        const text = await reviewVoiceTurn(heard, reviewFirst, (value) => {
          change("review");
          show("");
          answer("");
          return inspect(value);
        });
        if (!running.current || !text) break;
        show(text);
        answer("");
        const command = voiceCommand(text);
        if (command === "end") break;
        const replay = command !== "ask";
        const rate = replaySpeed(voice.speed, command);
        if (!replay) previous = "";
        change("thinking");
        let content = "";
        let playbackError: unknown;
        let interrupted = false;
        const flow = !read
          ? undefined
          : speechFlow(
              async (stream) => {
                if (!running.current || interrupted) return;
                change("speaking");
                if (overlap) captured = await listen(stream, rate);
                else
                  await voice.speak.mutateAsync({
                    stream,
                    rate,
                    text: "",
                    index: -1,
                  });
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
        generating.current = !replay;
        try {
          let waiting: Promise<boolean> | undefined;
          const turn: VoiceTurn = {
            pause:
              inline && allowFollowup && followup
                ? (until) => {
                    waiting = until;
                    generating.current = false;
                    change("working");
                  }
                : undefined,
            release: () => {
              generating.current = false;
              running.current = false;
            },
            onToken: (chunk) => {
              if (!running.current || interrupted) return;
              content += chunk;
              if (!inline) answer(content);
              flow?.push(chunk);
            },
          };
          const chat = replay || (await latest.current(text, turn));
          if (replay)
            turn.onToken(
              previous || "Nothing to repeat in this conversation yet.",
            );
          generating.current = false;
          if (waiting) {
            await flow?.finish(true);
            if (!(await waiting) || !running.current) break;
            // Let the new history and tray commit before the next turn.
            await new Promise((resolve) => setTimeout(resolve, 50));
            if (document.hidden || !document.hasFocus()) break;
            continue;
          }
          if (!chat && !interrupted) {
            if (running.current) voice.cancel();
            await flow?.finish(true);
            break;
          }
        } catch (e) {
          voice.cancel();
          await flow?.finish(true);
          throw e;
        }
        await flow?.finish(!running.current || interrupted);
        if (playbackError && !interrupted) throw playbackError;
        if (single) break;
        if (!interrupted && !replay) previous = content;
        // Yield for the latest chat history and clarification before routing
        // a follow-up that was captured during playback.
        if (running.current)
          await new Promise((resolve) =>
            setTimeout(resolve, overlap ? 30 : 300),
          );
      }
    } catch (e) {
      if (running.current) fail(voiceRecovery(e));
    } finally {
      generating.current = false;
      if (warm)
        void invoke("voice_session", { session, open: false }).catch(() => {});
      running.current = false;
      keepListening(false);
      change("ready");
    }
  }
  function leave() {
    end();
    closeLatest.current();
  }
  const content = (
    <div className={inline ? "space-y-2 text-sm" : "space-y-4 text-sm"}>
      {!inline && (
        <div className="work-scene">
          <Hearth compact activity={pose} />
        </div>
      )}
      <div
        className={
          inline
            ? "flex flex-wrap items-center justify-between gap-2"
            : "space-y-4"
        }
      >
        <div role="status" className="flex items-center gap-2 text-ember">
          {phase === "recording" ? (
            <Mic size={20} />
          ) : phase === "speaking" ? (
            <Volume2 size={20} />
          ) : (
            <AudioLines size={20} />
          )}
          {phase === "speaking" && overlap
            ? "Speaking · Mic on"
            : labels[phase]}
        </div>
        {phase === "ready" && ready && (
          <label className="block min-w-0">
            Conversation mode
            <select
              className={LABELED_FIELD}
              value={active}
              onChange={(e) => {
                chooseMode(e.target.value as VoiceMode);
                keepListening(false);
              }}
            >
              {voice.status.data?.playback && (
                <>
                  <option value="continuous">Continuous</option>
                  <option value="once">One spoken reply</option>
                </>
              )}
              <option value="text">One text reply</option>
            </select>
          </label>
        )}
        {phase === "ready" && ready && !single && (
          <label className="flex items-center gap-2">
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
        )}
        {phase === "ready" && ready && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className={CHECKBOX}
              checked={reviewFirst}
              onChange={(e) => reviewTurns(e.target.checked)}
            />
            Review each turn
          </label>
        )}
        {inline && allowFollowup && phase === "ready" && ready && !single && (
          <label
            className="flex items-center gap-2"
            title="This session only. The microphone stays off while creating."
          >
            <input
              type="checkbox"
              className={CHECKBOX}
              checked={continuous}
              onChange={(event) => keepListening(event.target.checked)}
            />
            Listen after creations
          </label>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {phase !== "ready" ? (
            <>
              <button autoFocus={inline} className={ACTION} onClick={leave}>
                <Square size={15} />
                End
              </button>
              {(phase === "speaking" || phase === "thinking") && (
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
                  {reviewFirst ? "Review now" : "Send now"}
                </button>
              )}
            </>
          ) : (
            <>
              {ready ? (
                <button autoFocus={inline} className={ACTION} onClick={start}>
                  Start conversation
                </button>
              ) : (
                <button autoFocus={inline} className={ACTION} onClick={setup}>
                  Set up Voice
                </button>
              )}
              {inline && (
                <button
                  className={ICON}
                  onClick={leave}
                  aria-label="Close voice chat"
                  title="Close voice chat (Esc)"
                >
                  <X size={18} />
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {review && (
        <TranscriptEditor
          scope={voice.project ?? ""}
          review={review}
          action="Use this turn"
        />
      )}
      {heard && (!inline || phase === "ready") && (
        <p className="line-clamp-3 wrap-anywhere text-muted">{heard}</p>
      )}
      {reply && <p className="max-h-44 overflow-auto wrap-anywhere">{reply}</p>}
      {(error || problem) && (
        <p role="alert" className="text-danger">
          {error || problem}
        </p>
      )}
      {ready && !review && phase !== "working" && (
        <p className="text-caption text-muted">
          {single
            ? "The microphone stops after one turn. Start again for another question."
            : phase === "ready"
              ? (reviewFirst ? "Review before sending. " : "") +
                (overlap
                  ? "Mic stays on during replies. Use headphones. "
                  : reviewFirst
                    ? "Mic off during replies. "
                    : "Pause to send. Mic off during replies. ") +
                (continuous
                  ? "Mic resumes after saved creations within 3 minutes."
                  : "Tools end voice chat.")
              : "Say “repeat that”, “repeat that slower” or “repeat that faster”. Say “stop listening” or press Esc to end."}
        </p>
      )}
    </div>
  );
  return inline ? (
    <section
      aria-label="Voice chat"
      className="relative mx-auto mt-auto mb-3 max-h-[45%] w-[calc(100%_-_2rem)] max-w-3xl shrink-0 overflow-auto rounded-3xl border border-[var(--glass-edge)] bg-[var(--glass)] p-4 text-sm shadow-lg"
    >
      {content}
    </section>
  ) : (
    <Sheet
      title="Voice chat"
      description={
        reviewFirst
          ? "Check each transcript before using it. Discarding ends this session."
          : "Pause after speaking to send your words to this chat."
      }
      close={leave}
    >
      {content}
    </Sheet>
  );
}
