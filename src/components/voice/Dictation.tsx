const TranscriptEditor = lazy(() => import("./TranscriptEditor"));
import Sheet from "../shared/Sheet";
import { lazy, Suspense, useState, useEffect } from "react";
import { Mic, Check, X, Undo2 } from "lucide-react";
import { ICON, ACTION } from "../../lib/constants/styles";
import type { Voice } from "../../lib/queries/useVoice";
export default function Dictation({
  voice,
  setup,
  busy,
}: {
  voice: Voice;
  setup: () => void;
  busy: boolean;
}) {
  const [seconds, setSeconds] = useState(0);
  const recording = voice.dictate.isPending && voice.phase === "recording";
  useEffect(() => {
    if (!recording) return;
    setSeconds(0);
    const timer = setInterval(
      () => setSeconds((s) => Math.min(s + 1, 120)),
      1000,
    );
    return () => clearInterval(timer);
  }, [recording]);
  if (voice.review)
    return (
      <Sheet
        title="Review dictation"
        description="Microphone off. Only approved text goes into your draft."
        close={voice.review.discard}
      >
        <Suspense fallback={<p role="status">Opening transcript…</p>}>
          <TranscriptEditor
            scope={voice.project ?? ""}
            review={voice.review}
            action="Insert in draft"
          />
        </Suspense>
      </Sheet>
    );
  if (!voice.dictate.isPending)
    return (
      <>
        {voice.undoDictation && (
          <button
            type="button"
            className={ICON}
            title="Undo dictation"
            aria-label="Undo dictation"
            disabled={busy}
            onClick={voice.undoDictation}
          >
            <Undo2 size={18} />
          </button>
        )}
        <button
          type="button"
          className={ICON}
          title="Dictate message"
          aria-label="Dictate message"
          disabled={busy || voice.speak.isPending}
          onClick={() => {
            if (!voice.status.data?.whisper || !voice.status.data.model)
              setup();
            else voice.dictate.mutate();
          }}
        >
          <Mic size={19} />
        </button>
      </>
    );
  return (
    <div className="flex flex-1 items-center gap-2">
      <Mic size={17} className="text-ember" />
      <span role="status" className="flex-1 text-sm tabular-nums">
        {recording
          ? "Listening · " +
            Math.floor(seconds / 60) +
            ":" +
            String(seconds % 60).padStart(2, "0") +
            " / 2:00"
          : voice.phase === "starting"
            ? "Opening microphone…"
            : "Transcribing…"}
      </span>
      <button
        type="button"
        className={ICON}
        onClick={voice.cancel}
        title="Discard recording"
        aria-label="Discard recording"
      >
        <X size={18} />
      </button>
      {recording && (
        <button type="button" className={ACTION} onClick={voice.finish}>
          <Check size={16} />
          Done
        </button>
      )}
    </div>
  );
}
