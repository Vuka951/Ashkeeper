import { location } from "../../lib/queries/library";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import type { Voice } from "../../lib/queries/useVoice";
import { useRef, useLayoutEffect, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Check,
  BookmarkPlus,
  Paintbrush,
  AudioLines,
  Copy,
  FileText,
  Volume2,
  Square,
} from "lucide-react";
import { BUTTON, ICON } from "../../lib/constants/styles";
import type { Picture, Message, AudioTake } from "../../lib/types/chat";
function Recording({ id, chat }: { id: number; chat: string }) {
  const audio = useQuery({
    queryKey: ["chat-audio", chat, id],
    queryFn: () => invoke<ArrayBuffer>("chat_audio", { chat, id }),
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  });
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!audio.data) return;
    const path = URL.createObjectURL(
      new Blob([audio.data], { type: "audio/wav" }),
    );
    setUrl(path);
    return () => URL.revokeObjectURL(path);
  }, [audio.data]);
  return audio.error ? (
    <p role="alert">{String(audio.error)}</p>
  ) : url ? (
    <audio
      aria-label="Saved recording"
      controls
      src={url}
      className="my-2 w-full"
    />
  ) : (
    <p role="status">Loading audio…</p>
  );
}
export default function MessageList({
  chatId,
  remember,
  voice,
  reuse,
  revise,
  remix,
  messages,
  busy,
  streaming,
  jump,
}: {
  chatId: string;
  remember: (value: string) => void;
  voice: Voice;
  reuse: (images: Picture[]) => void;
  remix: (audio: AudioTake[], reply: string) => void;
  revise: (images: Picture[], reply: string) => void;
  messages: Message[];
  busy: boolean;
  streaming: boolean;
  jump?: { index: number };
}) {
  const [playing, setPlaying] = useState<string>();
  const region = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const [copied, setCopied] = useState(-1);
  useLayoutEffect(() => {
    const el = region.current;
    if (el && nearBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);
  useLayoutEffect(() => {
    if (jump)
      region.current
        ?.querySelector('[data-message="' + jump.index + '"]')
        ?.scrollIntoView({ block: "center" });
  }, [jump]);
  let group: Picture[] = [];
  const sources = messages.map((m) => {
    if (m.role === "user" && m.images) group = m.images;
    return group;
  });
  return (
    <div
      ref={region}
      className="min-h-0 flex-1 overflow-y-auto px-6"
      onScroll={(e) => {
        const el = e.currentTarget;
        nearBottom.current =
          el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}
    >
      <div className="mx-auto max-w-3xl space-y-6 py-6 wrap-anywhere">
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div
              data-message={i}
              key={i}
              className="group flex items-center justify-end gap-1"
            >
              <button
                type="button"
                className={
                  ICON +
                  " opacity-60 hover:opacity-100 focus-visible:opacity-100"
                }
                title="Save as memory"
                aria-label="Save as memory"
                disabled={busy}
                onClick={() => remember(m.content)}
              >
                <BookmarkPlus size={16} />
              </button>
              <div className="w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-hover px-4 py-3 whitespace-pre-wrap">
                {!!m.images?.length && (
                  <button
                    type="button"
                    className="mb-2 flex flex-wrap items-center gap-2 rounded-lg text-sm text-ember hover:underline"
                    disabled={busy}
                    onClick={() => reuse(m.images!)}
                    title="Use these images again"
                  >
                    {m.images.map((photo) => (
                      <img
                        key={photo.id}
                        className="size-16 rounded-lg bg-canvas object-contain"
                        src={photo.thumb}
                        alt={photo.name}
                      />
                    ))}
                    Use again
                  </button>
                )}
                {m.audio?.map((t, j) => (
                  <details
                    key={t.id}
                    open={playing === i + "-" + j}
                    className="mb-2 text-sm"
                    onToggle={(e) => {
                      const key = i + "-" + j;
                      if (e.currentTarget.open) setPlaying(key);
                      else setPlaying((old) => (old === key ? undefined : old));
                    }}
                  >
                    <summary className="cursor-pointer text-ember">
                      Take {j + 1} · Small-
                      {t.kind === "music" ? "Music" : "SFX"} · {t.seconds}s ·
                      Seed {t.seed}
                    </summary>
                    {!busy && playing === i + "-" + j && (
                      <Recording id={t.id} chat={chatId} />
                    )}
                    <p>{t.prompt}</p>
                    <p className="text-muted">{t.analysis}</p>
                  </details>
                ))}
                {m.file && (
                  <span className="mb-2 flex items-center gap-2 text-sm text-ember">
                    <FileText size={16} />
                    {m.file}
                  </span>
                )}
                {m.content}
              </div>
            </div>
          ) : (
            <article key={i} data-message={i}>
              <div className="mb-2 flex items-center gap-2">
                <img className="size-7" src="/keeper.png" alt="" />
                <strong className="font-semibold">Ashkeeper</strong>
                <span className="truncate text-caption text-muted">
                  {[m.model, m.cinder].filter(Boolean).join(" · ")}
                </span>
              </div>
              <div className="space-y-3 leading-7 [&_code]:rounded [&_code]:bg-sidebar [&_code]:px-1 [&_code]:text-sm [&_h1]:text-xl [&_h2]:text-lg [&_h3]:font-semibold [&_li]:ml-6 [&_ol]:list-decimal [&_pre]:overflow-auto [&_pre]:rounded-xl [&_pre]:bg-sidebar [&_pre]:p-4 [&_table]:block [&_table]:overflow-auto [&_td]:border [&_td]:border-edge [&_td]:p-2 [&_ul]:list-disc">
                <Markdown
                  remarkPlugins={[remarkGfm]}
                  skipHtml
                  components={{
                    img: () => null,
                    a: ({ children }) => <span>{children}</span>,
                  }}
                >
                  {m.content}
                </Markdown>
                {!!m.passages?.length && (
                  <section
                    aria-label="Library passages"
                    className="mt-4 border-t border-line pt-2 text-sm"
                  >
                    <p className="text-caption text-muted">
                      Passages sent to the model
                    </p>
                    {m.passages.map((h, j) => (
                      <details key={j} className="py-1">
                        <summary className="cursor-pointer wrap-anywhere text-lilac">
                          [{j + 1}] {location(h)}
                        </summary>
                        <p className="my-2 whitespace-pre-wrap wrap-anywhere">
                          {h.text}
                        </p>
                      </details>
                    ))}
                  </section>
                )}
              </div>
              {streaming && i === messages.length - 1 ? (
                !m.content && (
                  <p
                    role="status"
                    className="text-sm text-muted motion-safe:animate-pulse"
                  >
                    Preparing a reply…
                  </p>
                )
              ) : (
                <div className="mt-1 flex items-center gap-2 text-sm text-muted">
                  {!!m.content &&
                    !m.tool &&
                    !!messages[i - 1]?.audio?.length && (
                      <button
                        className={BUTTON + " min-h-control text-ember"}
                        disabled={busy}
                        onClick={() => {
                          setPlaying(undefined);
                          remix(messages[i - 1].audio!, m.content);
                        }}
                      >
                        <AudioLines size={16} />
                        Send to Studio
                      </button>
                    )}
                  {m.truncated
                    ? "Reply limit reached"
                    : m.interrupted
                      ? "Interrupted"
                      : m.stopped && "Stopped"}
                  {m.content && (
                    <button
                      className={ICON}
                      disabled={
                        voice.dictate.isPending ||
                        busy ||
                        (voice.speak.isPending && voice.playing !== i)
                      }
                      aria-label={
                        voice.playing === i ? "Stop reading" : "Read aloud"
                      }
                      title={
                        voice.playing === i ? "Stop reading" : "Read aloud"
                      }
                      onClick={() =>
                        voice.playing === i
                          ? voice.cancel()
                          : voice.speak.mutate({ text: m.content, index: i })
                      }
                    >
                      {voice.playing === i ? (
                        <Square size={16} className="text-ember" />
                      ) : (
                        <Volume2 size={17} />
                      )}
                    </button>
                  )}
                  {m.content && (
                    <button
                      className={ICON}
                      title="Copy reply"
                      aria-label="Copy reply"
                      onClick={async () => {
                        await navigator.clipboard.writeText(m.content);
                        setCopied(i);
                        setTimeout(() => setCopied(-1), 1400);
                      }}
                    >
                      {copied === i ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                  )}
                  {!!m.content &&
                    !m.tool &&
                    sources[i].some((p) => p.canvas) && (
                      <button
                        className={BUTTON + " min-h-control text-ember"}
                        disabled={busy}
                        onClick={() => revise(sources[i], m.content)}
                      >
                        <Paintbrush size={16} />
                        Send to Canvas
                      </button>
                    )}
                </div>
              )}
            </article>
          ),
        )}
      </div>
    </div>
  );
}
