import { memories, memoryContext } from "./memory";
import type { Project } from "./projects";
import { searchLibrary, type Passage } from "./library";
import { useState, useRef } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { historyOptions, remove, reply, save, stop } from "./desktop";
import { imageInputs } from "../utils/files";
import { prompt } from "../utils/prompt";
import { label } from "../utils/models";
import type { Chat, Message, Model, Attachment, Cinder } from "../types/chat";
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
  const [text, setText] = useState("");
  const [draftId, setDraftId] = useState(0);
  const [file, setFile] = useState<Attachment | null>(null);
  const [cinder, setCinder] = useState<Cinder | null>(null);
  const effective = inherit && project && !file ? defaults : books;
  const pending = useRef(new Map<string, string>());
  const cancelled = useRef(false);
  const lock = useRef(false);
  const client = useQueryClient();
  const history = useQuery(historyOptions);
  const update = () =>
    client.invalidateQueries({ queryKey: historyOptions.queryKey });
  const erase = useMutation({
    mutationFn: remove,
    onSuccess: async (_, id) => {
      if (active?.id === id) select();
      await update();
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
      if (lock.current || !(spoken ?? text).trim()) return;
      lock.current = true;
      cancelled.current = false;
      setError("");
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
        project: project?.id,
        id: active?.id ?? crypto.randomUUID(),
        title: active?.title ?? body.split("\n")[0].slice(0, 65),
        messages: [...prior, question],
      };
      let content = "";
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
          },
        ],
      });
      try {
        setText("");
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
          ? await imageInputs(
              photos.map((p) => ({
                ...p,
                png: p.png ?? pending.current.get(p.id),
              })),
              chat.id,
            )
          : undefined;
        if (cancelled.current) {
          setActive(active);
          setText(text);
          return;
        }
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
        if (!complete && !content) {
          setActive(active);
          setText(text);
          return;
        }
        const result = render(!complete);
        setActive(result);
        for (const p of photos) if (p.png) pending.current.set(p.id, p.png);
        setFile(attachment(result));
        try {
          await save(
            result,
            Array.from(pending.current, ([id, png]) => ({ id, png })),
          );
          pending.current.clear();
          await update();
        } catch (e) {
          setError(
            "Could not save this reply. Copy it before switching chats. " +
              String(e),
          );
        }
        return complete ? result : undefined;
      } catch (e) {
        setText(text);
        setActive(active);
        if (!cancelled.current) setError(String(e));
      } finally {
        lock.current = false;
      }
    },
  });
  function select(chat?: Chat) {
    if (lock.current) return;
    setInherit(
      chat?.messages.findLast((m) => m.role === "user")?.projectSources ??
        !chat?.messages.findLast((m) => m.role === "user")?.books?.length,
    );
    setBooks(chat?.messages.findLast((m) => m.role === "user")?.books ?? []);
    setActive(chat);
    setDraftId((n) => n + 1);
    setText("");
    pending.current.clear();
    setFile(attachment(chat));
    setCinder(null);
    setError("");
  }
  return {
    active,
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
