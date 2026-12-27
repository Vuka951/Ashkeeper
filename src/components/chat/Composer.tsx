import {
  calculationRequest,
  localCommandNotice,
} from "../../lib/utils/calculationRequest";
import TableEntry from "./TableEntry";
import ScreenCapture from "./ScreenCapture";
import PatchEntry from "./PatchEntry";
import SourcePicker from "./SourcePicker";
import {
  checkFileDrop,
  takeDrag,
  shelfType,
  mergeMedia,
  clearDrag,
  dragAsset,
} from "./shelfDrag";
import ImageTools, { useVision } from "./ImageTools";
import Dictation from "../voice/Dictation";
import type { Voice } from "../../lib/queries/useVoice";
import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  Plus,
  Image,
  Map,
  Music2,
  MicVocal,
  Volume2,
  Paintbrush,
  SlidersHorizontal,
  UsersRound,
  BookOpen,
  PanelsTopLeft,
  Paperclip,
  AudioLines,
  ArrowUp,
  Square,
  X,
  Brain,
  FileText,
  Flame,
} from "lucide-react";
import * as Switch from "@radix-ui/react-switch";
import { useMutation } from "@tanstack/react-query";
import { ACTION, BUTTON, ICON } from "../../lib/constants/styles";
import ExcerptPreview from "./ExcerptPreview";
import CodeEntry from "./CodeEntry";
import DocumentSelection from "./DocumentSelection";
import { documentSet, readAttachment } from "../../lib/utils/files";
import type { Attachment, Model, Cinder, Panel } from "../../lib/types/chat";
const Calculation = lazy(() => import("./Calculation"));
const ideas = [
  ["Image", Image, "Create an image of "],
  ["Map", Map, "Generate a top-down map of "],
  ["Music", Music2, "Compose instrumental music for "],
  ["Song", MicVocal, "Generate a song with vocals about "],
  ["Sound", Volume2, "Create a sound effect of "],
] as const;
const tools = [
  ["canvas", Paintbrush, "Canvas", "Paint a reference or edit images"],
  ["studio", SlidersHorizontal, "Studio", "Mix tracks and edit audio"],
  ["workspace", PanelsTopLeft, "Workspace", "Open your project workspace"],
  ["library", BookOpen, "Library", "Connect documents to this chat"],
  ["cinders", UsersRound, "Assistants", "Choose or create an assistant"],
] as const;
interface Props {
  during?: boolean;
  next?: boolean;
  lockDraft?: boolean;
  textOnly?: () => void;
  dropAllowed?: boolean;
  open?: (panel: Panel) => void;
  voice: Voice;
  setup: () => void;
  talk: () => void;
  text: string;
  change: (s: string) => void;
  send: () => void;
  stop: () => void;
  busy: boolean;
  input: RefObject<HTMLTextAreaElement | null>;
  model?: Model;
  thinking: boolean;
  think: (b: boolean) => void;
  chatId: string;
  file: Attachment | null;
  attach: (f: Attachment | null) => void;
  cinder: Cinder | null;
  clear: () => void;
  localAction: boolean;
  manage: () => void;
  ready: boolean;
}
export default function Composer({
  textOnly,
  during = false,
  next = false,
  lockDraft = false,
  dropAllowed = true,
  open,
  voice,
  setup,
  talk,
  text,
  change,
  send,
  stop,
  busy,
  input,
  model,
  thinking,
  think,
  chatId,
  file,
  attach,
  cinder,
  clear,
  localAction,
  manage,
  ready,
}: Props) {
  const [creating, create] = useState(false);
  const tray = useId();
  useEffect(() => {
    if (!creating) return;
    const tools = document.getElementById(tray);
    tools?.querySelector("button")?.focus({ preventScroll: true });
    tools?.scrollIntoView({ block: "nearest" });
  }, [creating, tray]);
  const upload = useRef<HTMLInputElement>(null);
  const [preview, expand] = useState(false);
  const [composing, setComposing] = useState(false);
  const [over, setOver] = useState(false);
  const [dropError, rejectDrop] = useState("");
  const read = useMutation({
    gcTime: 0,
    mutationFn: async (sources: File[] | (() => Promise<Attachment>)) => {
      if (typeof sources === "function") return sources();
      const adding = sources.every(
        (f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name),
      );
      if (!adding && sources.length > 1) {
        if (sources.length > 4 || sources.some((f) => /^image\//.test(f.type)))
          throw Error(
            "Choose up to four images or up to four documents separately.",
          );
        const documents = [];
        for (const f of sources) {
          const doc = await readAttachment(f);
          if (doc.images) throw Error("Choose images separately.");
          documents.push({ name: f.name, text: doc.text, bom: doc.bom });
        }
        return documentSet(documents)!;
      }
      const images = file?.asText ? [] : [...(file?.images ?? [])];
      if (adding && images.length + sources.length > 4)
        throw Error(
          "Use up to four images at once. Remove an image to make room.",
        );
      for (const source of sources) {
        const item = await readAttachment(source);
        if (!item.images) return item;
        images.push(...item.images);
      }
      return { name: "Images", text: "", images };
    },
  });
  function loadAttachment(source: File[] | (() => Promise<Attachment>)) {
    rejectDrop("");
    read.mutate(source, {
      onSuccess: (f) => {
        // Release source files and decoded pixels once the draft owns them.
        read.reset();
        attach(f);
        input.current?.focus();
      },
    });
  }
  const listening = voice.dictate.isPending;
  const vision = useVision(model?.id, !!file?.images && !file.asText);
  const notice = localCommandNotice(text, !!file, during || next || busy);
  const disabled =
    !!notice ||
    !!(
      file?.images &&
      !file.asText &&
      !vision.status.data?.installed &&
      (localStorage.getItem("creation.mode") ?? "Automatic") !== "Automatic"
    ) ||
    !!(file?.asText && !file.text.trim()) ||
    listening ||
    !text.trim() ||
    read.isPending ||
    lockDraft ||
    (busy && !next);
  function begin(starter: string) {
    const draft = ideas.find(([, , prompt]) => text.startsWith(prompt));
    change(starter + (draft ? text.slice(draft[2].length) : text));
    create(false);
    input.current?.focus();
  }
  const [calculation, review] = useState<string>();
  const expression =
    !during && !next && !file ? calculationRequest(text) : undefined;
  const calcRequest = expression !== undefined;
  useEffect(() => {
    if (busy || !calcRequest || text !== calculation) review(undefined);
  }, [busy, calcRequest, calculation, text]);
  const codeButton = useRef<HTMLButtonElement>(null);
  const codeRequest =
    !during && !next && /^\/code(?:\s|$)/i.test(text.trimStart());
  function submit() {
    if (!disabled) {
      create(false);
      if (calcRequest) {
        review(text);
        return;
      }
      if (codeRequest) {
        if (codeButton.current) codeButton.current.click();
        else if (!file) create(true);
        else
          rejectDrop(
            "Attach a supported source file to open the code workshop.",
          );
        return;
      }
      if (!during && !next && !localAction && (!model || !ready)) manage();
      else send();
    }
  }
  const dropLocked = during || lockDraft || busy || read.isPending || listening;
  return (
    <form
      onKeyDown={(e) => {
        if (
          e.key === "Escape" &&
          creating &&
          !e.defaultPrevented &&
          e.currentTarget.contains(e.target as Node)
        ) {
          e.stopPropagation();
          create(false);
          input.current?.focus();
        }
      }}
      onDragOver={(e) => {
        if (
          !e.dataTransfer.types.includes(shelfType) &&
          !e.dataTransfer.types.includes("Files")
        )
          return;
        e.preventDefault();
        e.dataTransfer.dropEffect = dropLocked ? "none" : "copy";
        setOver(!dropLocked);
      }}
      onDragLeave={(e) => {
        if (!(
          e.relatedTarget instanceof Node &&
          e.currentTarget.contains(e.relatedTarget)
        ))
          setOver(false);
      }}
      onDrop={(e) => {
        setOver(false);
        const load = takeDrag(e.dataTransfer);
        if (
          !load &&
          !e.dataTransfer.types.includes("Files") &&
          !e.dataTransfer.types.includes(shelfType)
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        const asset = dragAsset();
        clearDrag();
        if (dropLocked) return;
        if (load)
          return loadAttachment(() =>
            mergeMedia(file, load, dropAllowed, asset),
          );
        if (e.dataTransfer.types.includes(shelfType)) {
          rejectDrop("Drag from this window to attach media.");
          return;
        }
        const files = Array.from(e.dataTransfer.files);
        try {
          checkFileDrop(files, file, dropAllowed);
          loadAttachment(files);
        } catch (error) {
          rejectDrop(error instanceof Error ? error.message : String(error));
        }
      }}
      data-over={over || undefined}
      data-compact-compose={
        !!(
          ready &&
          model &&
          !during &&
          !listening &&
          !creating &&
          !read.isPending &&
          !file &&
          !cinder &&
          !voice.error &&
          !notice &&
          !dropError &&
          !read.isError
        )
      }
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="rounded-3xl border border-edge bg-raised p-3 focus-within:border-muted data-[over]:ring-2 data-[over]:ring-ember"
    >
      {(file || cinder || read.isPending) && (
        <div className="mb-2 flex flex-wrap gap-2">
          {file?.audio?.map((take, i) => (
            <div key={take.id} className="w-full text-sm">
              <div className="flex items-center gap-2">
                <details className="min-w-0 flex-1 text-muted">
                  <summary className="cursor-pointer truncate text-ember">
                    Take {i + 1} · {take.kind === "music" ? "Music" : "SFX"} ·{" "}
                    {take.seconds}s · Local audio analysis
                  </summary>
                  <p className="mt-1 wrap-anywhere">{take.analysis}</p>
                  <p className="mt-1 line-clamp-3 wrap-anywhere">
                    {take.prompt}
                  </p>
                </details>
                <button
                  type="button"
                  className={ICON}
                  aria-label={"Remove take " + (i + 1)}
                  disabled={busy}
                  onClick={() => {
                    const audio = file.audio!.filter((t) => t.id !== take.id);
                    attach(audio.length ? { ...file, audio } : null);
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          ))}
          {file && !file.images && !file.audio && (
            <button
              type="button"
              className={BUTTON + " max-w-full bg-hover px-3 py-1.5"}
              title="Remove attachment"
              onClick={() => attach(null)}
            >
              <FileText size={16} />
              <span className="truncate">{file.name}</span>
              <X size={14} />
            </button>
          )}
          {file?.coverage && !file.images && !file.audio && !during && (
            <TableEntry
              attach={attach}
              file={file}
              busy={busy || lockDraft || listening || read.isPending}
            />
          )}
          {file?.coverage && !file.images && !file.audio && !during && (
            <PatchEntry
              attach={attach}
              file={file}
              busy={busy || lockDraft || listening || read.isPending}
            />
          )}
          {file?.coverage && !file.images && !file.audio && !during && (
            <CodeEntry
              button={codeButton}
              model={ready ? model?.id : undefined}
              file={file}
              question={codeRequest ? text.trimStart().slice(5).trim() : text}
              busy={busy || lockDraft || listening || read.isPending}
            />
          )}
          {(file?.images || file?.asText) && (
            <ImageTools
              vision={vision}
              chatId={chatId}
              key={file.images?.map((p) => p.id).join() ?? file.name}
              file={file}
              attach={attach}
              busy={busy || read.isPending}
            />
          )}
          {cinder && (
            <button
              type="button"
              className={BUTTON + " max-w-full bg-hover px-3 py-1.5 text-ember"}
              title="Remove Cinder"
              onClick={clear}
            >
              <Flame size={16} />
              <span className="truncate">{cinder.name}</span>
              <X size={14} />
            </button>
          )}
          {read.isPending && (
            <span role="status" className="text-sm text-muted">
              Reading file…
            </span>
          )}
        </div>
      )}
      {file?.coverage && (
        <details
          className="text-caption text-muted"
          onToggle={(e) => expand(e.currentTarget.open)}
        >
          <summary className="cursor-pointer">
            Preview excerpts · {file.coverage}
          </summary>
          {preview && file.documents && (
            <DocumentSelection
              question={text.trim()}
              documents={file.documents}
              attach={attach}
              busy={busy || read.isPending}
            />
          )}
          {preview && <ExcerptPreview file={file} question={text.trim()} />}
        </details>
      )}
      {notice && (
        <p role="status" className="text-sm text-ember">
          {notice}
        </p>
      )}
      {(dropError || read.isError) && (
        <p
          role="alert"
          className="mb-2 flex items-center justify-between pl-2 text-sm text-danger"
        >
          {dropError || String(read.error)}
          <button
            type="button"
            className={ICON}
            onClick={() => {
              rejectDrop("");
              read.reset();
            }}
            title="Dismiss"
            aria-label="Dismiss"
          >
            <X size={16} />
          </button>
        </p>
      )}
      {voice.error && (
        <p
          role="alert"
          className="flex items-center justify-between pl-2 text-sm text-danger"
        >
          {voice.error}
          <button
            className={ICON}
            onClick={voice.clear}
            type="button"
            aria-label="Dismiss voice error"
            title="Dismiss"
          >
            <X size={16} />
          </button>
        </p>
      )}
      <textarea
        ref={input}
        readOnly={listening || lockDraft}
        rows={2}
        className="block max-h-40 min-h-16 w-full resize-none px-2 py-1 leading-6 outline-none placeholder:text-muted [field-sizing:content]"
        value={text}
        placeholder={during ? "Ask a follow-up…" : "Ask or create…"}
        title="Enter to send · Shift + Enter for a new line · /help for local guidance"
        aria-label="Message Ashkeeper"
        onChange={(e) => change(e.target.value)}
        onPaste={(e) => {
          const f = Array.from(e.clipboardData.files);
          if (
            f[0]?.type.startsWith("image/") &&
            !during &&
            !busy &&
            !read.isPending
          ) {
            e.preventDefault();
            loadAttachment(f);
          }
        }}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={() => setComposing(false)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !composing &&
            !e.nativeEvent.isComposing &&
            e.keyCode !== 229
          ) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <div className="flex flex-wrap items-center gap-1">
        {!during && (
          <>
            {!listening && (
              <button
                type="button"
                className={
                  ICON + " aria-expanded:bg-hover aria-expanded:text-ember"
                }
                disabled={busy || read.isPending}
                onClick={() => create(!creating)}
                title={
                  creating
                    ? "Hide creation tools"
                    : "Create images, maps or audio and open editors"
                }
                aria-label="Create and explore"
                aria-expanded={creating}
                aria-controls={creating ? tray : undefined}
              >
                {creating ? <X size={19} /> : <Plus size={20} />}
              </button>
            )}
            <input
              type="file"
              multiple
              className="hidden"
              ref={upload}
              onChange={(e) => {
                const f = Array.from(e.target.files ?? []);
                if (f.length) loadAttachment(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              hidden={listening}
              className={ICON}
              disabled={busy || read.isPending}
              onClick={() => upload.current?.click()}
              title="Attach or drop up to four images or four documents"
              aria-label="Attach file"
            >
              <Paperclip size={19} />
            </button>
            {!listening && model?.thinking && (
              <Switch.Root
                disabled={busy}
                className={
                  BUTTON +
                  " h-9 px-2 text-muted hover:bg-hover data-[state=checked]:bg-hover data-[state=checked]:text-ember"
                }
                title="Allow more time for reasoning"
                aria-label="Reasoning"
                checked={thinking}
                onCheckedChange={think}
              >
                <Brain size={17} />
                <span className="hidden lg:inline">Reasoning</span>
                <Switch.Thumb className="flex h-4 w-7 items-center rounded-full bg-edge p-0.5 data-[state=checked]:justify-end data-[state=checked]:bg-ember">
                  <span className="size-3 rounded-full bg-ink in-data-[state=checked]:bg-coal" />
                </Switch.Thumb>
              </Switch.Root>
            )}
            <div className={listening ? "flex flex-1" : "ml-auto flex"}>
              {!listening && !busy && model && ready && !text.trim() && (
                <button
                  type="button"
                  className={ICON}
                  title="Voice chat"
                  aria-label="Voice chat"
                  disabled={read.isPending || voice.speak.isPending}
                  onClick={talk}
                >
                  <AudioLines size={19} />
                </button>
              )}
              <Dictation
                busy={busy || read.isPending}
                setup={setup}
                voice={voice}
              />
            </div>
          </>
        )}
        {during && (
          <span className="text-caption text-muted mr-auto" role="status">
            {lockDraft
              ? "Replying…"
              : next
                ? "After generation"
                : "Chat while creating"}
          </span>
        )}
        {!listening && busy && (
          <button
            type="button"
            onClick={stop}
            aria-label="Stop reply"
            title="Stop reply"
            className={ACTION + " size-10 rounded-full! px-0!"}
          >
            <Square size={16} fill="currentColor" />
          </button>
        )}
        {listening || (busy && (!next || !text.trim())) ? null : during ||
          next ||
          localAction ||
          calcRequest ||
          codeRequest ||
          (model && ready) ? (
          <button
            type="submit"
            className={ACTION + " size-10 rounded-full! px-0!"}
            disabled={disabled}
            title={
              calcRequest
                ? "Calculate locally"
                : codeRequest
                  ? "Open code workshop · Enter"
                  : next
                    ? "Queue message · Enter"
                    : "Send message · Enter"
            }
            aria-label={
              calcRequest
                ? "Calculate locally"
                : codeRequest
                  ? "Open code workshop"
                  : next
                    ? "Queue message"
                    : "Send message"
            }
          >
            <ArrowUp size={21} />
          </button>
        ) : (
          <button type="button" className={ACTION} onClick={manage}>
            {ready ? "Choose model" : "Set up engine"}
          </button>
        )}
      </div>
      {!during && creating && !listening && !busy && (
        <div id={tray}>
          {codeRequest && !file && (
            <p role="status" className="text-sm text-muted">
              Choose Source files, then press Enter again to review your code
              request.
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-1 border-t border-line pt-2">
            {textOnly && (
              <button
                type="button"
                className={BUTTON + " min-h-control px-2"}
                onClick={() => {
                  create(false);
                  textOnly();
                }}
                title="Skip tool selection"
              >
                <FileText size={17} />
                Send as text only
              </button>
            )}
            {!file && !dropLocked && (
              <SourcePicker
                key={"sources-" + chatId}
                attach={(source) => {
                  attach(source);
                  create(false);
                  input.current?.focus();
                }}
              />
            )}
            {ideas.map(([name, Glyph, prompt]) => (
              <button
                type="button"
                className={BUTTON + " min-h-control px-2 hover:bg-hover"}
                key={name}
                title={prompt + "…"}
                onClick={() => begin(prompt)}
              >
                <Glyph size={17} className="text-ember" />
                {name}
              </button>
            ))}
            {!file && !dropLocked && (
              <ScreenCapture
                model={model?.id}
                key={chatId}
                attachText={(text) => {
                  attach({ name: "Reviewed text.txt", text, asText: true });
                  create(false);
                  input.current?.focus();
                }}
                attach={(picture) => {
                  attach({ name: picture.name, text: "", images: [picture] });
                  create(false);
                  input.current?.focus();
                }}
              />
            )}
          </div>
          {open && (
            <div className="flex flex-wrap gap-1">
              {tools.map(([panel, Glyph, name, hint]) => (
                <button
                  type="button"
                  className={
                    BUTTON +
                    " min-h-control px-2 text-muted hover:text-ink hover:bg-hover"
                  }
                  key={panel}
                  title={hint}
                  aria-label={"Open " + name}
                  onClick={() => {
                    if (
                      (panel === "canvas" || panel === "studio") &&
                      voice.speak.isPending
                    )
                      voice.cancel();
                    create(false);
                    open(panel);
                  }}
                >
                  <Glyph size={16} />
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {calcRequest && !busy && calculation === text && (
        <Suspense fallback={<span role="status">Calculating…</span>}>
          <Calculation
            request={expression}
            replace={(value) => {
              review(undefined);
              change(value);
              input.current?.focus();
            }}
            close={() => review(undefined)}
          />
        </Suspense>
      )}
    </form>
  );
}
