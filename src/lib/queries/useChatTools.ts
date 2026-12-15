import { documentRequest, noteReference } from "./documents";
import { helpRequest } from "../utils/capabilities";
import { folderRequest } from "../utils/folders";
import { followUp, type ToolMemory } from "./toolMemory";
import { useMutation } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { useCollection } from "./useCollection";
import { choose, forget, type Folder } from "./agent";
import {
  runComputer,
  type ToolInput,
  type Choice,
  type Review,
} from "./chatTools";
import { wantsTools, namedCommand, imageRequest } from "../utils/toolRequest";

export function useChatTools() {
  const memory = useRef<ToolMemory>({});
  const commands = useCollection("commands");
  const [folder, setFolder] = useState<Folder | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const resolve = useRef<((value: Choice | null) => void) | null>(null);
  const [copies, setCopies] = useState<{
    names: string[];
    suggested: string[];
  } | null>(null);
  const selected = useRef<((names: string[]) => void) | null>(null);
  function chooseCopies(names: string[]) {
    selected.current?.(names);
    selected.current = null;
    setCopies(null);
  }
  const abort = useRef<AbortController | null>(null);
  function answer(value: Choice | null) {
    resolve.current?.(value);
    resolve.current = null;
    setReview(null);
  }
  function cancel() {
    abort.current?.abort();
    answer(null);
    chooseCopies([]);
  }
  const disconnect = useMutation({ mutationFn: forget });
  async function releaseFolder() {
    if (folder) await disconnect.mutateAsync();
    memory.current = {};
    setFolder(null);
  }
  function clear() {
    cancel();
    memory.current = {};
    setFolder(null);
    if (folder) disconnect.mutate();
  }
  async function run(input: ToolInput) {
    const controller = new AbortController();
    abort.current = controller;
    const mode = "ask";
    return runComputer({
      ...input,
      memory: memory.current,
      connectedId: folder?.id,
      commands: commands.items,

      signal: controller.signal,
      connect: async (location, hit) => {
        if (
          !hit &&
          folder &&
          (!location ||
            location === folder.location ||
            (location === "desktop" && folder.desktop))
        )
          return folder;
        if (controller.signal.aborted) throw Error("Stopped.");
        const picked = await choose(
          {
            chat: true,
            find: mode,
            create: mode,
            append: mode,
            edit: mode,
            duplicate: mode,
            move_copies: mode,
          },
          location,
          hit,
          folder?.id,
        );
        if (!picked) throw Error("No folder selected.");
        if (controller.signal.aborted) {
          await forget();
          setFolder(null);
          throw Error("Stopped.");
        }
        const next = { ...picked, location };
        delete memory.current.copies;
        delete memory.current.last;
        delete memory.current.hits;
        setFolder(next);
        return next;
      },
      pick: (names, suggested) =>
        new Promise<string[]>((resolve) => {
          selected.current = resolve;
          setCopies({ names, suggested });
        }),
      review: async (request) => {
        setReview(request);
        const choice = await new Promise<Choice | null>((accept) => {
          resolve.current = accept;
        });
        if (!choice) throw Error("Edit canceled. Nothing changed.");
        return choice;
      },
    });
  }
  function follows(text: string) {
    const action = followUp(text);
    return action?.kind === "recall" ? !!memory.current.last : !!action;
  }
  function direct(text: string) {
    return (
      !!helpRequest(text, commands.items) ||
      !!documentRequest(text) ||
      !!noteReference(text) ||
      follows(text) ||
      !!folderRequest(text) ||
      !!imageRequest(text) ||
      !!namedCommand(text, commands.items)
    );
  }
  function matches(text: string) {
    return (
      direct(text) ||
      wantsTools(text) ||
      commands.items.some((c) =>
        text
          .trim()
          .toLowerCase()
          .startsWith(c.name.toLowerCase() + " "),
      )
    );
  }
  return {
    commands: commands.items,
    folder,
    review,
    copies,
    chooseCopies,
    releaseFolder,
    answer,
    clear,
    cancel,
    run,
    matches,
    direct,
    disconnect,
  };
}
export type ChatTools = ReturnType<typeof useChatTools>;
