import { useState } from "react";
import { Download } from "lucide-react";
import Sheet from "../shared/Sheet";
import {
  BUTTON,
  ACTION,
  LABELED_FIELD,
  CHECKBOX,
} from "../../lib/constants/styles";
import type { Voice } from "../../lib/queries/useVoice";
const languages = {
  auto: "Detect automatically",
  en: "English",
  sr: "Serbian",
  cs: "Czech",
  hr: "Croatian",
  de: "German",
  es: "Spanish",
  fr: "French",
  it: "Italian",
  pt: "Portuguese",
};
export default function VoiceSettings({
  voice,
  close,
}: {
  voice: Voice;
  close: () => void;
}) {
  const { status, download, kokoro, voiceBytes } = voice;
  const [pending, choose] = useState("");
  const needsPack = !!pending && !status.data?.kokoro;
  return (
    <Sheet
      title="Voice"
      description="Dictation fills in your draft. You can edit it before sending. Audio stays in memory during transcription."
      close={() => {
        if (voice.speak.isPending) voice.cancel();
        close();
      }}
    >
      <div className="space-y-5 text-sm">
        {status.isError && (
          <button className={ACTION} onClick={() => status.refetch()}>
            Check voice tools again
          </button>
        )}
        {status.data && !status.data.whisper && (
          <p role="alert" className="text-danger">
            Install whisper.cpp with whisper-cli on your PATH, then restart
            Ashkeeper.
          </p>
        )}
        {status.data && !status.data.model && (
          <div>
            <p className="mb-2">
              Dictation uses the multilingual Whisper Base model from Hugging
              Face.
            </p>
            <button
              className={ACTION}
              disabled={download.isPending || kokoro.isPending}
              onClick={() => download.mutate()}
            >
              <Download size={16} />
              {download.isPending
                ? Math.floor(voice.progress / 1e6) + " of 148 MB"
                : "Download Whisper · 148 MB"}
            </button>
            {download.isError && (
              <p role="alert" className="text-danger">
                {String(download.error)}
              </p>
            )}
          </div>
        )}
        <label className="block">
          Dictation language
          <select
            className={LABELED_FIELD}
            value={voice.lang}
            onChange={(e) => voice.setLang(e.target.value)}
          >
            {Object.entries(languages).map(([v, name]) => (
              <option key={v} value={v}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div className="space-y-4 border-t border-edge pt-4">
          <h3 className="font-medium">Read aloud</h3>
          {status.data && !status.data.playback && (
            <p role="alert" className="text-danger">
              No system voice found. On Linux, install eSpeak NG.
            </p>
          )}
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              className={CHECKBOX}
              checked={voice.auto}
              disabled={!status.data?.playback}
              onChange={(e) => voice.setAuto(e.target.checked)}
            />
            Read new replies automatically
          </label>
          <label className="block">
            Reading speed
            <select
              className={LABELED_FIELD}
              value={voice.speed}
              onChange={(e) => voice.setSpeed(Number(e.target.value))}
            >
              <option value="140">Slower</option>
              <option value="180">Normal</option>
              <option value="220">Faster</option>
            </select>
          </label>
          {status.data && (
            <label className="block">
              Offline voice
              <select
                className={LABELED_FIELD}
                disabled={voice.speak.isPending || kokoro.isPending}
                value={pending || voice.speaker}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value.startsWith("kokoro:") && !status.data?.kokoro)
                    choose(value);
                  else {
                    choose("");
                    voice.setSpeaker(value);
                  }
                }}
              >
                <option value="">System default</option>
                <optgroup label="Kokoro · English">
                  <option value="kokoro:Emma">Emma · British English</option>
                  <option value="kokoro:Michael">
                    Michael · American English
                  </option>
                </optgroup>
                {status.data.speakers?.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          )}
          {!status.data?.kokoro && (
            <div>
              <p className="text-muted mb-2">
                Emma and Michael share one offline download. Setup also installs
                the speech engine and needs Python 3.12.
              </p>
              <button
                className={ACTION}
                disabled={
                  kokoro.isPending ||
                  download.isPending ||
                  voice.speak.isPending
                }
                onClick={() => {
                  kokoro.mutate(undefined, {
                    onSuccess: () => {
                      voice.setSpeaker(pending || "kokoro:Emma");
                      choose("");
                    },
                  });
                }}
              >
                <Download size={16} />
                {kokoro.isPending
                  ? voiceBytes >= 350000000
                    ? "Setting up voices…"
                    : Math.floor(voiceBytes / 1e6) + " of 350 MB"
                  : "Get Emma and Michael · 350 MB"}
              </button>
              {kokoro.isError && (
                <p role="alert" className="text-danger">
                  {String(kokoro.error)}
                </p>
              )}
            </div>
          )}
          {!needsPack && (
            <button
              className={BUTTON + " text-ember min-h-control"}
              disabled={!status.data?.playback}
              onClick={() =>
                voice.speak.isPending
                  ? voice.cancel()
                  : voice.speak.mutate({
                      index: -1,
                      text: "Welcome to Ashkeeper. Shall we plan our next adventure?",
                    })
              }
            >
              {voice.speak.isPending ? "Stop preview" : "Preview voice"}
            </button>
          )}
          {voice.error && <p role="alert">{voice.error}</p>}
          <p className="text-muted">
            Kokoro reads one sentence at a time and prepares the next while you
            listen.
          </p>
        </div>
      </div>
    </Sheet>
  );
}
