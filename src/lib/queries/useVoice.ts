import {
  voicePreferences,
  voiceKey,
  type VoiceSetting,
} from "../utils/voicePreferences";
import { useTranscriptReview } from "./useTranscriptReview";
import { sameDraft, restoreCaret } from "../utils/dictationEdit";
import { enqueue } from "./downloads";
import { useMemo, useEffect, useRef, useState, type RefObject } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { invoke, Channel } from "@tauri-apps/api/core";
import { insertSpeech, spokenText } from "../utils/speech";

type Status = {
  whisper: boolean;
  model: boolean;
  playback: boolean;
  speakers?: string[];
  locales?: Record<string, string>;
  kokoro?: boolean;
};
type Phase = "starting" | "recording" | "transcribing";
export function useVoice(
  input: RefObject<HTMLTextAreaElement | null>,
  change: (value: string) => void,
  project?: string,
) {
  const status = useQuery({
    queryKey: ["voice"],
    networkMode: "always",
    queryFn: () => invoke<Status>("voice_status"),
  });
  const [revision, refresh] = useState(0);
  const preferences = useMemo(
    () => voicePreferences(localStorage, project),
    [project, revision],
  );
  const { speaker: preferred, lang, speed, override } = preferences;
  function setPreference(key: VoiceSetting, value: string) {
    localStorage.setItem(voiceKey(key, project), value);
    refresh((n) => n + 1);
  }
  function inheritVoice() {
    if (!project) return;
    for (const key of ["lang", "speed", "speaker"] as const)
      localStorage.removeItem(voiceKey(key, project));
    refresh((n) => n + 1);
  }
  const speaker =
    preferred.startsWith("kokoro:") && status.data?.kokoro === false
      ? ""
      : preferred;
  const [phase, setPhase] = useState<Phase>("starting");
  const [playing, setPlaying] = useState<number>();
  const [error, setError] = useState("");
  const [auto, setAuto] = useState(
    localStorage.getItem("voice.auto") === "yes",
  );
  const [progress, setProgress] = useState(0);
  const [reviewFirst, setReviewFirst] = useState(
    localStorage.getItem("voice.review") === "yes",
  );
  const { review, inspect, discard } = useTranscriptReview();
  const aborted = useRef(false);
  const [last, remember] = useState<{
    field: HTMLTextAreaElement;
    value: string;
    start: number;
    end: number;
    expected: string;
  }>();
  useEffect(() => {
    if (last && !sameDraft(last.field, input.current, last.expected))
      remember(undefined);
  });
  function undoDictation() {
    remember(undefined);
    if (
      !last ||
      document.hidden ||
      !sameDraft(last.field, input.current, last.expected)
    )
      return;
    change(last.value);
    restoreCaret(
      last.field,
      () => input.current,
      last.value,
      last.start,
      last.end,
    );
  }
  const download = useMutation({
    mutationFn: async () => {
      setProgress(0);
      await enqueue(
        "download_whisper",
        {},
        "Whisper Base",
        147951465,
        setProgress,
      );
      await status.refetch();
    },
  });
  const [voiceBytes, setVoiceBytes] = useState(0);
  const kokoro = useMutation({
    mutationFn: async () => {
      setVoiceBytes(0);
      await enqueue("download_kokoro", {}, "Kokoro", 349886476, setVoiceBytes);
      await status.refetch();
    },
  });
  const control = useMutation({
    networkMode: "always",
    mutationFn: (cancel: boolean) => invoke("voice_control", { cancel }),
    onError: (e) => setError(String(e)),
  });
  const dictate = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: async () => {
      const field = input.current;
      if (!field) return;
      const { value, selectionStart, selectionEnd } = field;
      aborted.current = false;
      setError("");
      setPhase("starting");
      let live = true;
      const notify = new Channel<Phase>((phase) => {
        if (live && !aborted.current) setPhase(phase);
      });
      const text = await invoke<string | null>("dictate", {
        lang,
        notify,
      }).finally(() => {
        live = false;
      });
      if (
        !text ||
        aborted.current ||
        !sameDraft(field, input.current, value) ||
        document.hidden
      )
        return;
      const words = reviewFirst ? await inspect(text) : text;
      if (
        !words?.trim() ||
        aborted.current ||
        document.hidden ||
        !sameDraft(field, input.current, value)
      )
        return;
      const next = insertSpeech(value, words, selectionStart, selectionEnd);
      change(next.value);
      remember({
        field,
        value,
        start: selectionStart,
        end: selectionEnd,
        expected: next.value,
      });
      restoreCaret(field, () => input.current, next.value, next.caret);
    },
    onError: (e) => setError(String(e)),
  });
  const speak = useMutation({
    gcTime: 0,
    networkMode: "always",
    mutationFn: async ({
      index,
      text,
      stream,
      rate = speed,
    }: {
      index: number;
      text: string;
      stream?: string;
      rate?: number;
    }) => {
      setPlaying(index);
      setError("");
      await invoke("speak", {
        text: spokenText(text),
        stream,
        speed: rate,
        speaker: speaker || null,
      });
    },
    onError: (e) => setError(String(e)),
    onSettled: () => setPlaying(undefined),
  });
  const exportSpeech = useMutation({
    gcTime: 0,
    networkMode: "always",
    mutationFn: (text: string) =>
      invoke("export_speech", {
        text: spokenText(text),
        speaker: speaker.slice(7),
        speed,
      }),
    onError: (e) => setError(String(e)),
  });
  const cancel = () => {
    aborted.current = true;
    discard();
    control.mutate(true);
  };
  useEffect(() => {
    function lock() {
      remember(undefined);
      discard();
      aborted.current = true;
      void invoke("voice_control", { cancel: true }).catch(() => {});
    }
    function hide() {
      if (document.hidden) discard();
    }
    window.addEventListener("voice-lock", lock);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("voice-lock", lock);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [discard]);
  return {
    status,
    exportSpeech,
    project,
    download,
    kokoro,
    voiceBytes,
    progress,
    error,
    phase,
    playing,
    speaker,
    override,
    inheritVoice,
    setSpeaker: (v: string) => setPreference("speaker", v),
    dictate,
    review,
    reviewFirst,
    setReviewFirst: (value: boolean) => {
      localStorage.setItem("voice.review", value ? "yes" : "no");
      setReviewFirst(value);
    },
    undoDictation: last ? undoDictation : undefined,
    speak,
    auto,
    speed,
    lang,
    cancel,
    finish: () => control.mutate(false),
    clear: () => setError(""),
    setLang: (v: string) => setPreference("lang", v),
    setSpeed: (v: number) => setPreference("speed", String(v)),
    setAuto: (v: boolean) => {
      localStorage.setItem("voice.auto", v ? "yes" : "no");
      setAuto(v);
    },
  };
}
export type Voice = ReturnType<typeof useVoice>;
