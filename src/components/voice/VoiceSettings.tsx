import { voiceLanguages, voiceSpeeds } from "../../lib/utils/voicePreferences";
import {
  voiceSample,
  sampleLimit,
  defaultSample,
} from "../../lib/utils/voiceSample";
import ChoiceSearch, { voiceChoices } from "./ChoiceSearch";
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
export default function VoiceSettings({
  voice,
  close,
}: {
  voice: Voice;
  close: () => void;
}) {
  const { status, download, kokoro, voiceBytes } = voice;
  const [sample, typeSample] = useState("");
  const preview = voiceSample(sample);
  const [pending, choose] = useState("");
  const needsPack = !!pending && !status.data?.kokoro;
  return (
    <Sheet
      title="Voice"
      description="Dictation fills in your draft. You can edit it before sending. Audio stays in memory during transcription."
      close={() => {
        if (voice.speak.isPending) voice.cancel();
        if (voice.playing === -1 || voice.speak.variables?.index === -1)
          voice.speak.reset();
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
        <p className="text-caption text-muted">
          Hold Alt or Option + Space in chat to dictate.{" "}
          {voice.project
            ? "Dictation language, reading speed and speaker apply to this project."
            : ""}
        </p>
        {voice.override && (
          <button
            className={BUTTON + " text-ember min-h-control"}
            disabled={voice.speak.isPending || kokoro.isPending}
            onClick={() => {
              choose("");
              voice.inheritVoice();
            }}
          >
            Use default voice settings for this project
          </button>
        )}
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={voice.reviewFirst}
            onChange={(e) => voice.setReviewFirst(e.target.checked)}
          />
          Review dictation before inserting
        </label>
        <ChoiceSearch
          label="Dictation language"
          choices={Object.entries(voiceLanguages).map(([value, name]) => ({
            name,
            value,
          }))}
          value={voice.lang}
          select={voice.setLang}
        />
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
              {voiceSpeeds.map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {status.data && (
            <ChoiceSearch
              voices
              label="Offline voice"
              choices={voiceChoices(
                status.data.speakers ?? [],
                status.data.locales ?? {},
              )}
              value={pending || voice.speaker}
              disabled={voice.speak.isPending || kokoro.isPending}
              select={(value) => {
                if (value.startsWith("kokoro:") && !status.data?.kokoro)
                  choose(value);
                else {
                  choose("");
                  voice.setSpeaker(value);
                }
              }}
            />
          )}
          {!status.data?.kokoro && (
            <div>
              <p className="text-muted mb-2">
                All six Kokoro voices share one offline download. Setup also
                installs the speech engine. Use Settings → Setup to get Python
                automatically.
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
            <details className="space-y-2">
              <summary className="text-ember cursor-pointer">
                Try your own words
              </summary>
              <label className="block">
                Preview text
                <textarea
                  className={LABELED_FIELD}
                  maxLength={sampleLimit}
                  value={sample}
                  placeholder={defaultSample}
                  onChange={(event) => typeSample(event.target.value)}
                />
              </label>
              {preview ? (
                <p className="text-muted text-caption wrap-anywhere">
                  Spoken version · {preview.spoken}
                </p>
              ) : (
                <p role="alert">Enter a short sentence to read aloud.</p>
              )}
              <button
                type="button"
                className={BUTTON + " text-ember min-h-control"}
                disabled={!sample}
                onClick={() => typeSample("")}
              >
                Use default sample
              </button>
            </details>
          )}
          {!needsPack && (
            <button
              className={BUTTON + " text-ember min-h-control"}
              disabled={
                !voice.speak.isPending && (!status.data?.playback || !preview)
              }
              onClick={() =>
                voice.speak.isPending
                  ? voice.cancel()
                  : voice.speak.mutate({
                      index: -1,
                      text: preview!.text,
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
