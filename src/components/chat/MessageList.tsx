import { lazy, Suspense, useSyncExternalStore, type RefObject } from "react";
import type { ReplyPreview } from "../../lib/utils/replyPreview";
import { useTranscriptWindow } from "./useTranscriptWindow";
import Hearth from "../shared/Hearth";
import ConflictChoices from "./ConflictChoices";
import { CampaignUndo, EntryLink } from "../projects/Campaign";
import SceneCard from "./SceneCard";
import MediaCard from "./MediaCard";
import { picturePairs } from "../../lib/utils/picturePairs";
import { MapPreview } from "./MapPreview";
import { guideAction } from "../../lib/utils/guide";
import type { Panel } from "../../lib/types/chat";
import Reader from "../library/Reader";
import {
  citationWarning,
  location,
  type Passage,
} from "../../lib/queries/library";
import { Children, memo, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import type { Voice } from "../../lib/queries/useVoice";
import { useRef, useLayoutEffect, useState } from "react";
import highlight from "rehype-highlight";
import CodeBlock from "./CodeBlock";
import Sheet, { InlineSheet } from "../shared/Sheet";
import {
  Ellipsis,
  ListChecks,
  Pencil,
  RotateCcw,
  GitBranch,
  StepForward,
} from "lucide-react";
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
import {
  ACTION,
  LABELED_FIELD,
  BUTTON,
  ICON,
} from "../../lib/constants/styles";
import type {
  RevisionRequest,
  Picture,
  Message,
  AudioTake,
} from "../../lib/types/chat";
const CaptureTasks = lazy(() => import("../projects/CaptureTasks"));
// Streaming a token or editing the draft should not re-highlight every earlier answer.
const Answer = memo(function Answer({
  content,
  live = false,
}: {
  content: string;
  live?: boolean;
}) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={live ? [] : [highlight]}
      skipHtml
      components={{
        pre: CodeBlock,
        img: () => null,
        a: ({ children }) => <span>{children}</span>,
      }}
    >
      {content}
    </Markdown>
  );
});
function StreamingAnswer({
  preview,
  region,
  pinned,
  insertion,
}: {
  preview: ReplyPreview;
  region: RefObject<HTMLDivElement | null>;
  pinned: RefObject<boolean>;
  insertion?: number;
}) {
  const content = useSyncExternalStore(preview.subscribe, preview.getSnapshot);
  useLayoutEffect(() => {
    if (pinned.current) followReply(region.current, insertion);
  }, [content, region, pinned, insertion]);
  return (
    <div
      data-stream-rich={content.length > 650 || content.includes("```")}
      className="space-y-3"
    >
      <Answer content={content} live />
    </div>
  );
}
function followReply(el: HTMLDivElement | null, insertion?: number) {
  if (!el) return;
  const pending = el.querySelector("[data-inline]");
  if (pending && insertion === undefined)
    pending.scrollIntoView({ block: "nearest" });
  else el.scrollTop = el.scrollHeight;
}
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
// Keep row event handlers current even when only the composer draft changes.
// Optional actions retain their presence as a separate render dependency.
function useAction<T extends (...args: never[]) => unknown>(handler: T): T {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  }, [handler]);
  return useMemo(
    () => ((...args: never[]) => latest.current(...args)) as T,
    [],
  );
}
const clock = new Intl.DateTimeFormat([], {
  hour: "2-digit",
  minute: "2-digit",
});
const Timestamp = memo(function Timestamp({ value }: { value: number }) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return (
    <time title={date.toLocaleString()} className="text-caption text-muted">
      {clock.format(date)}
    </time>
  );
});

export default function MessageList({
  children,
  undoTurn: undoTurnProp,
  chooseMemory: chooseMemoryProp,
  insertion,
  regenerate: regenerateProp,
  playAction: playActionProp,
  saveEdit: saveEditProp,
  saveMap: saveMapProp,
  project,
  open: openProp,
  chatId,
  remember: rememberProp,
  voice,
  reuse: reuseProp,
  revise: reviseProp,
  remix: remixProp,
  messages,
  busy,
  streaming,
  preview,
  jump,
  temporary,
  rerun: rerunProp,
  fork: forkProp,
}: {
  open: (panel: Panel) => void;
  children?: React.ReactNode;
  undoTurn?: () => void;
  chooseMemory?: ReturnType<
    typeof import("../../lib/queries/useChat").useChat
  >["chooseMemory"];
  insertion?: number;
  regenerate: import("./MediaCard").Regenerate;
  playAction: import("./AudioTools").PlayAction;
  saveEdit: (image: Picture, prompt: string) => void;
  saveMap: (map: import("../../lib/utils/maps").MapRecipe) => void;
  project?: string;
  chatId: string;
  remember: (value: string) => void;
  voice: Voice;
  reuse: (images: Picture[]) => void;
  remix: (audio: AudioTake[], reply: string) => void;
  revise: (images: Picture[], reply: string) => void;
  messages: Message[];
  busy: boolean;
  streaming: boolean;
  preview?: ReplyPreview;
  temporary: boolean;
  jump?: { index: number };
  rerun: (request: RevisionRequest) => void;
  fork: (index: number) => void;
}) {
  const [capture, reviewTasks] = useState<{
    scope: string;
    reply: string;
    chat: string;
  }>();
  const regenerate = useAction(regenerateProp);
  const playAction = useAction(playActionProp);
  const saveEdit = useAction(saveEditProp);
  const saveMap = useAction(saveMapProp);
  const open = useAction(openProp);
  const remember = useAction(rememberProp);
  const reuse = useAction(reuseProp);
  const revise = useAction(reviseProp);
  const remix = useAction(remixProp);
  const rerun = useAction(rerunProp);
  const fork = useAction(forkProp);
  const undo = useAction(() => undoTurnProp?.());
  const undoTurn = undoTurnProp ? undo : undefined;
  const choose = useAction(
    (...args: Parameters<NonNullable<typeof chooseMemoryProp>>) =>
      chooseMemoryProp!(...args),
  );
  const chooseMemory = chooseMemoryProp ? choose : undefined;
  const stopVoice = useAction(() => voice.cancel());
  const speak = useAction((text: string, index: number) =>
    voice.speak.mutate({ text, index }),
  );
  const exportVoice = useAction((text: string) =>
    voice.exportSpeech.mutate(text),
  );
  function shortcut(p: Passage) {
    const action = guideAction(p);
    return (
      action && (
        <button
          className={BUTTON + " min-h-control text-ember"}
          disabled={busy}
          onClick={() => open(action.panel)}
        >
          Open {action.label}
        </button>
      )
    );
  }
  const [collapsed, fold] = useState<number[]>([]);
  const [editing, edit] = useState<{ index: number; text: string }>();
  const [citation, read] = useState<Passage>();
  const [playing, setPlaying] = useState<string>();
  const region = useRef<HTMLDivElement>(null);
  const hasPending = Children.toArray(children).length > 0;
  const {
    start,
    end,
    pinned: nearBottom,
    scroll,
    move,
    latest,
  } = useTranscriptWindow(
    region,
    messages.length,
    jump,
    !!editing,
    voice.playing,
  );
  const previous = useRef({
    streaming,
    hasPending,
    jump,
    count: messages.length,
  });
  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = { streaming, hasPending, jump, count: messages.length };
    if (editing) return;
    if (
      (streaming && !last.streaming) ||
      (hasPending && !last.hasPending) ||
      (messages.length > last.count &&
        !last.streaming &&
        !last.hasPending &&
        last.jump === jump)
    )
      latest();
  }, [streaming, hasPending, messages.length, jump, editing]);
  const simple = localStorage.getItem("creation.mode") !== "Manual";
  const [more, expand] = useState<number>();
  const [copied, setCopied] = useState(-1);
  useLayoutEffect(() => {
    if (nearBottom.current) followReply(region.current, insertion);
  }, [messages, hasPending, insertion, start]);
  useLayoutEffect(() => {
    if (jump) {
      const index =
        messages[jump.index]?.continuation && messages[jump.index + 1]?.tool
          ? jump.index + 1
          : jump.index;
      region.current
        ?.querySelector('[data-message="' + index + '"]')
        ?.scrollIntoView({ block: "center" });
    }
  }, [jump]);
  const pairs = useMemo(
    () => picturePairs(messages, start, end),
    [messages, start, end],
  );
  const sources = useMemo(() => {
    let group: Picture[] = [];
    for (let i = start - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role === "user" && m.images) {
        group = m.images;
        break;
      }
    }
    return messages.slice(start, end).map((m) => {
      if (m.role === "user" && m.images) group = m.images;
      return group;
    });
  }, [messages, start, end]);
  // Count results, not the hidden continuation turns between them.
  // Keep the first picture of a mixed scene ready on small screens.
  let eagerFrom = messages.length;
  for (
    let count = 0;
    eagerFrom > Math.max(0, messages.length - 10) && count < 3;
  ) {
    if (messages[--eagerFrom].media) count++;
  }
  const cachedRows = useMemo(
    () =>
      messages.slice(start, end).map((m, offset) => {
        const i = start + offset;
        return m.role === "user" &&
          m.continuation &&
          messages[i + 1]?.tool ? null : editing?.index === i ? (
          <InlineSheet.Provider
            key={i}
            value={localStorage.getItem("creation.mode") !== "Manual"}
          >
            <Sheet
              title="Edit message"
              description="Send your edit in a new branch. The original conversation stays intact."
              close={() => edit(undefined)}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!editing.text.trim()) return;
                  rerun(editing);
                  edit(undefined);
                }}
              >
                <label className="block text-sm">
                  Your message
                  <textarea
                    autoFocus
                    className={LABELED_FIELD}
                    value={editing.text}
                    onChange={(e) => edit({ ...editing, text: e.target.value })}
                  />
                </label>
                <button
                  className={ACTION + " mt-4"}
                  disabled={busy || !editing.text.trim()}
                >
                  Send edit
                </button>
              </form>
            </Sheet>
          </InlineSheet.Provider>
        ) : m.role === "user" ? (
          <div
            data-message={i}
            key={i}
            data-speaker="you"
            className="group flex items-center justify-end gap-1"
          >
            {!temporary &&
              messages[i + 1]?.role === "assistant" &&
              !messages[i + 1].tool && (
                <button
                  className={ICON}
                  title="Edit message"
                  aria-label="Edit message"
                  disabled={busy}
                  onClick={() => edit({ index: i, text: m.content })}
                >
                  <Pencil size={15} />
                </button>
              )}
            <button
              type="button"
              className={
                ICON + " opacity-60 hover:opacity-100 focus-visible:opacity-100"
              }
              hidden={temporary}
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
                    {t.kind === "music" ? "Music" : "SFX"} · {t.seconds}s · Seed{" "}
                    {t.seed}
                  </summary>
                  {!temporary && !busy && playing === i + "-" + j && (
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
          <article
            key={i}
            data-message={i}
            data-speaker="keeper"
            data-quiet-label={
              (simple &&
                !!m.content &&
                !m.cinder &&
                !m.bookmarked &&
                more !== i) ||
              undefined
            }
            data-rich={
              !!(
                m.media ||
                m.map ||
                m.content.length > 650 ||
                m.content.includes("```")
              )
            }
          >
            <div className="mb-2 flex items-center gap-2">
              <div className="avatar-scene grid place-items-center shrink-0">
                {streaming && i === messages.length - 1 ? (
                  <Hearth compact activity={m.content ? "write" : "think"} />
                ) : (
                  <img className="size-8" src="/keeper.png" alt="" />
                )}
              </div>
              <strong className="font-semibold">Ashkeeper</strong>
              {m.timestamp && <Timestamp value={m.timestamp} />}
              {m.bookmarked && <span className="text-ember">★</span>}
              <span className="truncate text-caption text-muted">
                {[m.model, m.cinder].filter(Boolean).join(" · ")}
              </span>
            </div>
            <div className="space-y-3 leading-7 [&_code]:rounded [&_code]:bg-sidebar [&_code]:px-1 [&_code]:text-sm [&_h1]:text-xl [&_h2]:text-lg [&_h3]:font-semibold [&_li]:ml-6 [&_ol]:list-decimal [&_pre]:overflow-auto [&_pre]:rounded-xl [&_pre]:bg-sidebar [&_pre]:p-4 [&_table]:block [&_table]:overflow-auto [&_td]:border [&_td]:border-edge [&_td]:p-2 [&_ul]:list-disc">
              {m.tool &&
                !messages[i - 1]?.continuation &&
                messages[i + 1]?.continuation && (
                  <SceneCard
                    messages={messages}
                    start={i}
                    chat={chatId}
                    temporary={temporary}
                  />
                )}
              {m.media && (
                <MediaCard
                  post={busy ? undefined : saveEdit}
                  act={playAction}
                  regenerate={busy ? undefined : regenerate}
                  reuse={reuse}
                  previousImage={pairs[i - start]}
                  eager={i >= eagerFrom}
                  chat={chatId}
                  message={m}
                  temporary={temporary}
                />
              )}
              {m.map && (
                <MapPreview recipe={m.map} project={project} save={saveMap} />
              )}
              {!m.media && m.content.length > 1000 && (
                <button
                  className={BUTTON + " text-caption text-muted"}
                  onClick={() =>
                    fold(
                      collapsed.includes(i)
                        ? collapsed.filter((n) => n !== i)
                        : [...collapsed, i],
                    )
                  }
                >
                  {collapsed.includes(i) ? "Expand answer" : "Collapse answer"}
                </button>
              )}
              {!collapsed.includes(i) &&
                (m.media ? (
                  <details className="text-sm text-muted">
                    <summary className="cursor-pointer">Details</summary>
                    <Answer content={m.content} />
                    {m.images?.[0]?.canvas?.prompt &&
                      m.images[0].canvas.prompt !== m.media.prompt && (
                        <div className="mt-2 wrap-anywhere">
                          <strong>Render prompt</strong>
                          <p>{m.images[0].canvas.prompt}</p>
                        </div>
                      )}
                  </details>
                ) : preview && i === messages.length - 1 ? (
                  <StreamingAnswer
                    preview={preview}
                    region={region}
                    pinned={nearBottom}
                    insertion={insertion}
                  />
                ) : (
                  <Answer content={m.content} />
                ))}
              {m.undoEventId && project && !temporary && (
                <CampaignUndo id={m.undoEventId} scope={project} />
              )}
              {!!m.memoryConflicts?.length && chooseMemory && !temporary && (
                <ConflictChoices
                  key={chatId + "-" + m.timestamp}
                  project={project}
                  assistant={m.cinder}
                  pairs={m.memoryConflicts.filter((pair) =>
                    pair
                      .split(" and ")
                      .every((id) => m.memoryIds?.includes(Number(id))),
                  )}
                  excluded={messages[0]?.preferences?.excluded ?? []}
                  busy={busy}
                  choose={chooseMemory}
                  manage={() => open("memories")}
                />
              )}
              {!!m.worldSources?.length && (
                <details className="text-sm text-muted">
                  <summary>Project sources · {m.worldSources.length}</summary>
                  {m.worldSources.map((s, i) => (
                    <p key={i}>
                      {s}
                      {project && m.worldEntryIds?.[i] && (
                        <EntryLink
                          scope={project}
                          id={m.worldEntryIds[i]}
                          open={open}
                        />
                      )}
                    </p>
                  ))}
                </details>
              )}
              {!!m.memoryIds?.length && (
                <details className="text-caption text-muted">
                  <summary className="cursor-pointer">
                    Saved memories supplied · {m.memoryIds.length}
                  </summary>
                  Memory IDs {m.memoryIds.join(", ")}
                </details>
              )}
              {m.passages?.[0] && shortcut(m.passages[0])}
              {!!m.passages?.length && (
                <section
                  aria-label="Library passages"
                  className="mt-4 border-t border-line pt-2 text-sm"
                >
                  <p className="text-caption text-muted">
                    Passages sent to the model
                  </p>
                  {!m.guideRoute &&
                    !m.stopped &&
                    !m.interrupted &&
                    !(preview && i === messages.length - 1) && (
                      <p className="text-caption text-ember empty:hidden">
                        {citationWarning(m.content, m.passages.length)}
                      </p>
                    )}
                  {m.passages.map((h, j) => (
                    <details key={j} className="py-1">
                      <summary className="cursor-pointer wrap-anywhere text-lilac">
                        [{j + 1}] {location(h)}
                      </summary>
                      <p className="my-2 whitespace-pre-wrap wrap-anywhere">
                        {h.text}
                      </p>
                      {h.book && (
                        <button
                          className={BUTTON + " text-ember min-h-control"}
                          onClick={() => read(h)}
                        >
                          Open cited passage
                        </button>
                      )}
                    </details>
                  ))}
                </section>
              )}
            </div>
            {m.stats && (!simple || more === i || m.stats.dropped > 0) && (
              <details className="mt-2 text-caption text-muted">
                <summary className="cursor-pointer">
                  {m.stats.completion_tokens != null &&
                    m.stats.completion_tokens + " tokens · "}
                  {(m.stats.elapsed_ms / 1000).toFixed(2)} s
                  {m.stats.tokens_per_second != null &&
                    " · " + m.stats.tokens_per_second.toFixed(1) + " tokens/s"}
                  {m.stats.dropped > 0 && " · Earlier turns omitted"}
                </summary>
                <p className="mt-1">
                  Last generation · {m.stats.context.toLocaleString()} token
                  context
                </p>
                {m.stats.prompt_tokens != null && (
                  <p>
                    {m.stats.prompt_tokens} prompt tokens ·{" "}
                    {Math.round(
                      (100 *
                        (m.stats.prompt_tokens +
                          (m.stats.completion_tokens ?? 0))) /
                        m.stats.context,
                    )}
                    % context used
                  </p>
                )}
                {m.stats.first_ms != null && (
                  <p>
                    First output in {(m.stats.first_ms / 1000).toFixed(2)} s
                    after model load
                  </p>
                )}
                {m.stats.dropped > 0 && <p>Omitted turns: {m.stats.dropped}</p>}
              </details>
            )}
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
              <div
                data-reply-tools={
                  simple &&
                  more !== i &&
                  !m.tool &&
                  !m.stopped &&
                  !m.interrupted &&
                  !m.truncated &&
                  !messages[i - 1]?.audio?.length &&
                  voice.playing !== i &&
                  !sources[i - start].some((p) => p.canvas)
                    ? "compact"
                    : "full"
                }
                className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted"
              >
                {!!m.content && !m.tool && !!messages[i - 1]?.audio?.length && (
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
                {m.tool &&
                  (m.map || m.media) &&
                  i === messages.length - 1 &&
                  !messages[i - 1]?.continuation && (
                    <button
                      className={ICON}
                      aria-label="Undo creation"
                      title={
                        temporary
                          ? "Undo this creation in the temporary chat"
                          : "Return to before this creation. The original stays in chat history."
                      }
                      disabled={busy || !undoTurn}
                      onClick={() => undoTurn?.()}
                    >
                      <RotateCcw size={16} />
                    </button>
                  )}
                {!m.tool && messages[i - 1]?.role === "user" && (
                  <>
                    <button
                      className={ICON}
                      disabled={busy}
                      hidden={temporary}
                      title="Regenerate in a new branch"
                      aria-label="Regenerate response"
                      onClick={() => rerun({ index: i - 1 })}
                    >
                      <RotateCcw size={16} />
                    </button>
                    <button
                      className={ICON}
                      disabled={busy}
                      hidden={temporary || (simple && more !== i)}
                      title="Branch from here"
                      aria-label="Branch from here"
                      onClick={() => fork(i)}
                    >
                      <GitBranch size={16} />
                    </button>
                    {i === messages.length - 1 &&
                      (!simple || more === i || m.truncated || m.stopped) && (
                        <button
                          className={
                            m.truncated || m.stopped
                              ? BUTTON + " min-h-control text-ember"
                              : ICON
                          }
                          title="Continue generating"
                          aria-label="Continue generating"
                          disabled={busy}
                          onClick={() => rerun({ index: i - 1, extend: true })}
                        >
                          <StepForward size={16} />
                          {(m.truncated || m.stopped) && "Continue"}
                        </button>
                      )}
                  </>
                )}
                <span>
                  {m.truncated
                    ? "Reply limit reached"
                    : m.interrupted
                      ? "Interrupted"
                      : m.stopped && "Stopped"}
                </span>
                {m.content &&
                  (!simple || more === i || voice.playing === i) && (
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
                        voice.playing === i ? stopVoice() : speak(m.content, i)
                      }
                    >
                      {voice.playing === i ? (
                        <Square size={16} className="text-ember" />
                      ) : (
                        <Volume2 size={17} />
                      )}
                    </button>
                  )}
                {m.content &&
                  (!simple || more === i) &&
                  voice.speaker.startsWith("kokoro:") && (
                    <button
                      className={BUTTON}
                      disabled={busy || voice.exportSpeech.isPending}
                      onClick={() => exportVoice(m.content)}
                    >
                      Save speech WAV
                    </button>
                  )}
                {project &&
                  chatId &&
                  !temporary &&
                  !m.tool &&
                  m.content &&
                  (!simple || more === i) && (
                    <button
                      className={ICON}
                      title="Save project tasks"
                      aria-label="Save project tasks"
                      disabled={busy}
                      onClick={() =>
                        reviewTasks({
                          scope: project,
                          reply: m.content,
                          chat: chatId,
                        })
                      }
                    >
                      <ListChecks size={17} />
                    </button>
                  )}
                {m.content && (
                  <button
                    className={ICON}
                    title="Copy reply as Markdown"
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
                {undoTurn &&
                  i === messages.length - 1 &&
                  (!m.tool ||
                    messages[i - 1]?.continuation ||
                    (!m.media && !m.map)) &&
                  (!simple || more === i) && (
                    <button
                      className={BUTTON + " min-h-control"}
                      title={
                        temporary
                          ? "Undo this temporary turn"
                          : "Return to before this request. Keep the original in history."
                      }
                      disabled={busy}
                      onClick={undoTurn}
                    >
                      Undo turn
                    </button>
                  )}
                {simple && m.content && (
                  <button
                    className={ICON}
                    title="Read aloud, branch and show details"
                    aria-label="More reply actions"
                    aria-expanded={more === i}
                    onClick={() => expand(more === i ? undefined : i)}
                  >
                    <Ellipsis size={17} />
                  </button>
                )}
                {!!m.content &&
                  !m.tool &&
                  sources[i - start].some((p) => p.canvas) && (
                    <button
                      className={BUTTON + " min-h-control text-ember"}
                      disabled={busy}
                      onClick={() => revise(sources[i - start], m.content)}
                    >
                      <Paintbrush size={16} />
                      Send to Canvas
                    </button>
                  )}
              </div>
            )}
          </article>
        );
      }),
    [
      start,
      end,
      messages,
      busy,
      streaming,
      preview,
      insertion,
      chatId,
      project,
      temporary,
      simple,
      undoTurn,
      chooseMemory,
      collapsed,
      editing,
      playing,
      more,
      copied,
      voice.playing,
      voice.speak.isPending,
      voice.dictate.isPending,
      voice.speaker,
      voice.exportSpeech.isPending,
      regenerate,
      playAction,
      saveEdit,
      saveMap,
      open,
      remember,
      reuse,
      revise,
      remix,
      rerun,
      fork,
      stopVoice,
      speak,
      exportVoice,
      sources,
      pairs,
    ],
  );
  const rows = hasPending ? [...cachedRows] : cachedRows;
  if (hasPending)
    rows.splice(
      insertion === undefined || insertion < start
        ? rows.length
        : insertion - start,
      0,
      <div key="pending" data-inline className="space-y-4 pb-2">
        {children}
      </div>,
    );
  return (
    <div
      data-transcript=""
      ref={region}
      className="min-h-0 flex-1 overflow-y-auto px-6"
      onScroll={scroll}
      style={{ overflowAnchor: "none" }}
    >
      {capture &&
        capture.scope === project &&
        capture.chat === chatId &&
        !temporary && (
          <Suspense fallback={<p role="status">Opening tasks…</p>}>
            <CaptureTasks
              scope={capture.scope}
              reply={capture.reply}
              chat={capture.chat}
              close={() => reviewTasks(undefined)}
              open={() => {
                reviewTasks(undefined);
                open("workspace");
              }}
            />
          </Suspense>
        )}
      {citation?.book && (
        <Reader
          book={citation.book}
          citation={citation}
          close={() => read(undefined)}
        />
      )}
      <div className="mx-auto max-w-3xl space-y-6 py-6 wrap-anywhere">
        {start > 0 && (
          <button
            className={BUTTON + " min-h-control text-ember"}
            disabled={!!editing}
            onClick={() => move(-1)}
          >
            Earlier messages
          </button>
        )}
        {rows}
        {end < messages.length && (
          <div className="flex items-center justify-between gap-3">
            <button
              className={BUTTON + " min-h-control text-ember"}
              disabled={!!editing}
              onClick={() => move(1)}
            >
              Newer messages
            </button>
          </div>
        )}
        {end < messages.length && (
          <div className="sticky bottom-1 flex justify-end pointer-events-none">
            <button
              className={
                BUTTON +
                " min-h-control px-3 pointer-events-auto bg-raised shadow-lg border border-edge text-ember"
              }
              disabled={!!editing}
              onClick={latest}
            >
              Latest
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
