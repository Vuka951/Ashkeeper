import type { ChatTools } from "../../lib/queries/useChatTools";
import Dictation from "../voice/Dictation";
import type { Voice } from "../../lib/queries/useVoice";
import { useRef, useState, type RefObject } from "react";
import {
  Paperclip,
  Monitor,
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
import { readAttachment } from "../../lib/utils/files";
import type { Attachment, Model, Cinder } from "../../lib/types/chat";
interface Props {
  tools: ChatTools;
  voice: Voice;
  setup: () => void;
  text: string;
  change: (s: string) => void;
  send: () => void;
  stop: () => void;
  busy: boolean;
  input: RefObject<HTMLTextAreaElement | null>;
  model?: Model;
  thinking: boolean;
  think: (b: boolean) => void;
  file: Attachment | null;
  attach: (f: Attachment | null) => void;
  cinder: Cinder | null;
  clear: () => void;
  manage: () => void;
  ready: boolean;
}
export default function Composer({
  tools,
  voice,
  setup,
  text,
  change,
  send,
  stop,
  busy,
  input,
  model,
  thinking,
  think,
  file,
  attach,
  cinder,
  clear,
  manage,
  ready,
}: Props) {
  const upload = useRef<HTMLInputElement>(null);
  const [composing, setComposing] = useState(false);
  const read = useMutation({
    mutationFn: readAttachment,
    onSuccess: (f) => {
      attach(f);
      input.current?.focus();
    },
  });
  const listening = voice.dictate.isPending;
  const direct = !file && !cinder && tools.direct(text);
  const disabled = listening || !text.trim() || read.isPending || busy;
  function submit() {
    if (!disabled) {
      if (!direct && (!model || !ready)) manage();
      else send();
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="rounded-3xl border border-edge bg-raised p-3 focus-within:border-muted"
    >
      {(file || cinder || read.isPending) && (
        <div className="mb-2 flex flex-wrap gap-2">
          {file && (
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
      {read.isError && (
        <p
          role="alert"
          className="mb-2 flex items-center justify-between pl-2 text-sm text-danger"
        >
          {String(read.error)}
          <button
            type="button"
            className={ICON}
            onClick={() => read.reset()}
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
        readOnly={listening}
        rows={2}
        className="block max-h-40 min-h-16 w-full resize-none px-2 py-1 leading-6 outline-none placeholder:text-muted [field-sizing:content]"
        value={text}
        placeholder={
          tools.active
            ? "Find a file, edit a note or run a command…"
            : "Message Ashkeeper…"
        }
        aria-label="Message Ashkeeper"
        onChange={(e) => change(e.target.value)}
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
      <div className="flex items-center gap-2">
        <input
          type="file"
          className="hidden"
          ref={upload}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) read.mutate(f);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          hidden={listening}
          className={ICON}
          disabled={busy || tools.active || read.isPending}
          onClick={() => upload.current?.click()}
          title="Attach a searchable PDF, text or code file"
          aria-label="Attach file"
        >
          <Paperclip size={19} />
        </button>
        {!listening && (
          <button
            type="button"
            className={ICON + " aria-pressed:bg-hover aria-pressed:text-ember"}
            title="Use computer commands"
            aria-label="Computer commands"
            aria-pressed={tools.active}
            disabled={
              busy ||
              !!file ||
              !!cinder ||
              read.isPending ||
              tools.disconnect.isPending
            }
            onClick={() => {
              if (tools.active) tools.clear();
              else tools.setActive(true);
              input.current?.focus();
            }}
          >
            <Monitor size={18} />
          </button>
        )}
        {!listening && !tools.active && model?.thinking && (
          <Switch.Root
            disabled={busy}
            className={
              BUTTON +
              " h-9 px-2 text-muted hover:bg-hover data-[state=checked]:bg-hover data-[state=checked]:text-ember"
            }
            title="Allow more time for reasoning"
            checked={thinking}
            onCheckedChange={think}
          >
            <Brain size={17} />
            Reasoning
            <Switch.Thumb className="flex h-4 w-7 items-center rounded-full bg-edge p-0.5 data-[state=checked]:justify-end data-[state=checked]:bg-ember">
              <span className="size-3 rounded-full bg-ink in-data-[state=checked]:bg-coal" />
            </Switch.Thumb>
          </Switch.Root>
        )}
        <div className={listening ? "flex flex-1" : "ml-auto"}>
          <Dictation
            busy={busy || read.isPending}
            setup={setup}
            voice={voice}
          />
        </div>
        {listening ? null : busy ? (
          <button
            type="button"
            onClick={stop}
            aria-label="Stop reply"
            title="Stop reply"
            className={ACTION + " size-10 rounded-full! px-0!"}
          >
            <Square size={16} fill="currentColor" />
          </button>
        ) : direct || (model && ready) ? (
          <button
            type="submit"
            className={ACTION + " size-10 rounded-full! px-0!"}
            disabled={disabled}
            title="Send message"
            aria-label="Send message"
          >
            <ArrowUp size={21} />
          </button>
        ) : (
          <button type="button" className={ACTION} onClick={manage}>
            {ready ? "Choose model" : "Set up engine"}
          </button>
        )}
      </div>
    </form>
  );
}
