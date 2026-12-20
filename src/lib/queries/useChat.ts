import { useDrafts, recover, recoveryKey, type Recovery } from "./drafts";
import { memories, memoryContext } from "./memory";
import type { Project } from "./projects";
import { searchLibrary, type Passage } from "./library";
import { invoke } from "@tauri-apps/api/core";
import { useState, useRef } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { historyOptions, remove, reply, save, stop } from "./desktop";
import { imageInputs } from "../utils/files";
import { prompt } from "../utils/prompt";
import { label } from "../utils/models";
import type {
  Chat,
  ChatSummary,
  Message,
  Model,
  Attachment,
  Cinder,
} from "../types/chat";
function recent(chat?: Chat) {
  return (
    chat?.messages.findLast((m) => m.role === "user" && m.images !== undefined)
      ?.images ?? []
  );
}
function attachment(chat?: Chat): Attachment | null {
  const audio = chat?.messages.findLast((m) => m.role === "user")?.audio;
  if (audio?.length) return { name: "Studio", audio, text: "" };
  const images = recent(chat);
  return images.length ? { name: "Images", text: "", images } : null;
}
export function useChat(project?: Project, defaults: number[] = []) {
  const [inherit, setInherit] = useState(true);
  const [books, setBooks] = useState<number[]>([]);
  const [active, setActive] = useState<Chat>();
  const [error, setError] = useState("");
  const drafts = useDrafts();
  const { text, change: setText } = drafts;
  const [unsaved, keep] = useState(recover);
  const [failedQuestion, retryQuestion] = useState("");
  const [saveError, reportSave] = useState("");
  const [draftId, setDraftId] = useState(0);
  const [file, setFile] = useState<Attachment | null>(null);
  const [cinder, setCinder] = useState<Cinder | null>(null);
  const effective = inherit && project && !file ? defaults : books;

  const cancelled = useRef(false);
  const lock = useRef(false);
  const client = useQueryClient();
  const history = useQuery(historyOptions);
  const update = () =>
    client.invalidateQueries({ queryKey: historyOptions.queryKey });
  const [deleted, setDeleted] = useState<string[]>([]);
  const [jump, setJump] = useState<{ index: number }>();
  const load = useMutation({
    mutationFn: (item: ChatSummary) =>
      invoke<Chat>("load_chat", { id: item.id }),
    onSuccess: (chat, item) => {
      select(chat);
      if (item.hit != null) setJump({ index: item.hit });
    },
    onError: (e) => setError(String(e)),
  });
  const organize = useMutation({
    mutationFn: ({
      id,
      title,
      pinned = false,
      archived = false,
    }: ChatSummary) => invoke("organize_chat", { id, title, pinned, archived }),
    onSuccess: async (_, { id, title, pinned, archived }) => {
      if (active?.id === id) {
        if (archived && !active.archived) select();
        else setActive({ ...active, title, pinned, archived });
      }
      await update();
    },
  });
  const undo = useMutation({
    mutationFn: (id: string) => invoke("undo_delete", { id }),
    onSuccess: async (_, id) => {
      setDeleted((ids) => ids.filter((i) => i !== id));
      await update();
    },
    onError: (e) => setError(String(e)),
  });
  const erase = useMutation({
    mutationFn: remove,
    onSuccess: async (_, id) => {
      if (active?.id === id) select(undefined, project?.id, false);
      drafts.forget(id);
      setDeleted((ids) => [...ids, id]);
      window.setTimeout(
        () => setDeleted((ids) => ids.filter((i) => i !== id)),
        10000,
      );
      await update();
    },
  });
  const persist = useMutation({
    retry: 1,
    retryDelay: 500,
    mutationFn: ({ chat, uploads }: Recovery) => save(chat, uploads),
    onSuccess: async () => {
      localStorage.removeItem(recoveryKey);
      keep(undefined);
      reportSave("");
      await update();
    },
    onError: (e, record) => {
      keep(record);
      let message = "Could not save “" + record.chat.title + "”. " + String(e);
      try {
        localStorage.setItem(recoveryKey, JSON.stringify(record));
      } catch {
        message += " Keep the window open until the save succeeds.";
      }
      reportSave(message);
    },
  });
  const send = useMutation({
    mutationFn: async ({
      model,
      thinking,
      spoken,
      onToken,
    }: {
      model: Model;
      spoken?: string;
      onToken?: (chunk: string) => void;
      thinking: boolean;
    }) => {
      if (lock.current || unsaved || !(spoken ?? text).trim()) return;
      lock.current = true;
      cancelled.current = false;
      setError("");
      retryQuestion("");
      const prior = active?.messages ?? [];
      const body = (spoken ?? text).trim();
      const photos = file?.asText ? [] : (file?.images ?? []);
      const previous = recent(active);
      const changed =
        previous.length !== photos.length ||
        photos.some((p, i) => p.id !== previous[i]?.id);
      let passages: Passage[] | undefined;
      const question: Message = {
        books: books.length ? books : undefined,
        projectSources: project ? inherit : undefined,
        role: "user",
        content: body,
        audio: file?.audio,
        file: photos.length || file?.audio ? undefined : file?.name,
        images: changed
          ? photos.map(({ id, name, thumb, canvas }) => ({
              id,
              name,
              thumb,
              canvas,
            }))
          : undefined,
      };
      const chat = {
        pinned: active?.pinned,
        archived: active?.archived,
        project: project?.id,
        id: active?.id ?? crypto.randomUUID(),
        title: active?.title ?? body.split("\n")[0].slice(0, 65),
        messages: [...prior, question],
      };
      const finishDraft = drafts.begin(chat.id);
      let content = "";
      let truncated = false;
      let interrupted = false;
      const render = (stopped = false): Chat => ({
        ...chat,
        messages: [
          ...chat.messages,
          {
            role: "assistant",
            passages,
            content,
            model: label(model.name),
            cinder: cinder?.name,
            stopped,
            truncated,
            interrupted,
          },
        ],
      });
      async function finish(complete: boolean) {
        finishDraft(!!content);
        if (!content) {
          setActive(active);
          retryQuestion(body);
          return;
        }
        const result = render(!complete);
        setActive(result);
        setFile(attachment(result));
        const uploads = photos.flatMap(({ id, png }) =>
          png ? [{ id, png }] : [],
        );
        try {
          await persist.mutateAsync({ chat: result, uploads });
        } catch {
          return;
        }
        return complete ? result : undefined;
      }
      try {
        setActive(render());
        const context = memoryContext(await memories(project?.id), project?.id);
        if (effective.length && !cancelled.current) {
          if (file)
            throw Error(
              "Clear the attachment or disconnect Library before sending.",
            );
          passages = (await searchLibrary(effective, body)).slice(0, 4);
          if (!passages.length)
            throw Error("No passages found. Check your Library selection.");
        }
        const images = photos.length
          ? await imageInputs(photos, chat.id)
          : undefined;
        if (cancelled.current) return await finish(false);
        const complete = await reply({
          model: model.id,
          thinking: model.thinking && thinking,
          images,
          library: passages ? true : undefined,
          messages: prompt(
            prior,
            body,
            cinder,
            file,
            passages,
            project?.instructions,
            context +
              (spoken
                ? "\nThis is a spoken conversation. Keep your reply short and easy to hear."
                : ""),
          ),
          emit: (chunk) => {
            content += chunk;
            if (!cancelled.current) onToken?.(chunk);
            setActive(render());
          },
        });
        truncated = !!complete?.truncated;
        return await finish(!!complete);
      } catch (e) {
        interrupted = !cancelled.current;
        if (interrupted) setError(String(e));
        return await finish(false);
      } finally {
        lock.current = false;
      }
    },
  });
  function select(chat?: Chat, scope = project?.id, remember = true) {
    if (lock.current || unsaved) return;
    const saved = drafts.switchTo(
      chat?.id,
      scope,
      remember ? { file, cinder, books, inherit } : undefined,
    );
    const last = chat?.messages.findLast((m) => m.role === "user");
    setInherit(saved?.inherit ?? last?.projectSources ?? !last?.books?.length);
    setBooks(saved?.books ?? last?.books ?? []);
    setJump(undefined);
    setActive(chat);
    setDraftId((n) => n + 1);
    setFile(saved ? saved.file : attachment(chat));
    setCinder(saved?.cinder ?? null);
    retryQuestion("");
    setError("");
  }
  return {
    active,
    unsaved,
    saveError,
    retrying: persist.isPending,
    discard: () => {
      localStorage.removeItem(recoveryKey);
      keep(undefined);
      reportSave("");
      if (active?.id === unsaved?.chat.id && active) {
        drafts.switchTo(undefined, project?.id);
        setActive(undefined);
        setFile(null);
        setCinder(null);
        setInherit(true);
        setBooks([]);
      }
    },
    retrySave: () => {
      if (unsaved) persist.mutate(unsaved);
    },
    failedQuestion,
    warning: drafts.warning,
    books: effective,
    inherit,
    setBooks: (value: number[]) => {
      setBooks(value);
      setInherit(false);
    },
    useDefaults: () => {
      setBooks([]);
      setInherit(true);
    },
    move: async (id?: string) => {
      if (!active) return;
      const last = active.messages.findLastIndex((m) => m.role === "user");
      const moved = {
        ...active,
        project: id,
        messages: active.messages.map((m, i) =>
          i === last ? { ...m, books: undefined, projectSources: !!id } : m,
        ),
      };
      await save(moved, []);
      setActive(moved);
      await update();
    },
    text,
    setText,
    file,
    setFile,
    draftId,
    cinder,
    setCinder,
    history,
    load,
    organize,
    deleted,
    undo,
    jump,
    erase,
    send,
    select,
    error,
    setError,
    stop: () => {
      cancelled.current = true;
      return stop().catch((e) => setError(String(e)));
    },
  };
}
