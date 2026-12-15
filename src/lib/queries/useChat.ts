import { readTools } from "../utils/toolCatalog";
import { useChatTools } from "./useChatTools";
import { useState, useRef } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { historyOptions, remove, reply, save, stop } from "./desktop";
import { prompt } from "../utils/prompt";
import { label } from "../utils/models";
import type { Chat, Message, Model, Attachment, Cinder } from "../types/chat";
export function useChat() {
  const tools = useChatTools();
  const [active, setActive] = useState<Chat>();
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<Attachment | null>(null);
  const [cinder, setCinder] = useState<Cinder | null>(null);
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
    }: {
      model?: Model;
      thinking: boolean;
    }) => {
      if (
        lock.current ||
        !text.trim() ||
        (!model && (file || cinder || !tools.direct(text)))
      )
        return;
      lock.current = true;
      setError("");
      const prior = active?.messages ?? [];
      const body = text.trim();
      let tool = !file && !cinder && tools.matches(body);
      const question: Message = {
        role: "user",
        content: body,
        file: file?.name,
      };
      const chat = {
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
            content,
            model: model ? label(model.name) : undefined,
            tool,
            cinder: cinder?.name,
            stopped,
          },
        ],
      });
      try {
        setText("");
        setActive(render());
        let complete = true;
        let proposal: string | undefined;
        if (!tool && model) {
          const available = !file && !cinder;
          complete = await reply({
            model: model.id,
            thinking,
            messages: prompt(prior, body, cinder, file, tools.commands),
            tools: available ? readTools() : undefined,
            onTool: available
              ? (raw) => {
                  proposal = raw;
                }
              : undefined,
            emit: (chunk) => {
              content += chunk;
              setActive(render());
            },
          });
        }
        if (complete && (tool || proposal)) {
          tool = true;
          content = await tools.run({
            proposal,
            model: model?.id ?? "",
            task: body,
            thinking: !!model?.thinking && thinking,
            progress: (message) => {
              content = message;
              setActive(render());
            },
          });
        }
        if (!complete && !content) {
          setActive(active);
          setText(text);
          return;
        }
        const result = render(!complete);
        setActive(result);
        setFile(null);
        try {
          await save(result);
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
        setError(String(e));
      } finally {
        lock.current = false;
      }
    },
  });
  function select(chat?: Chat) {
    if (lock.current) return;
    tools.clear();
    setActive(chat);
    setText("");
    setFile(null);
    setCinder(null);
    setError("");
  }
  return {
    active,
    tools,
    text,
    setText,
    file,
    setFile,
    cinder,
    setCinder,
    history,
    erase,
    send,
    select,
    error,
    setError,
    stop: () => {
      tools.cancel();
      return stop().catch((e) => setError(String(e)));
    },
  };
}
