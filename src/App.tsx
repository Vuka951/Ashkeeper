import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PanelLeft, ShieldCheck, SquarePen } from "lucide-react";
import { modelOptions, readyOptions } from "./lib/queries/desktop";
import { useChat } from "./lib/queries/useChat";
import type { Chat, Panel } from "./lib/types/chat";
import { ACTION, BUTTON, ICON } from "./lib/constants/styles";
import Sidebar from "./components/chat/Sidebar";
import Composer from "./components/chat/Composer";
import Welcome from "./components/chat/Welcome";
import Starters from "./components/chat/Starters";
import MessageList from "./components/chat/MessageList";
import ModelMenu from "./components/models/ModelMenu";
import Library from "./components/models/Library";
import Sheet from "./components/shared/Sheet";
import Cinders from "./components/chat/Cinders";

export default function App() {
  const chat = useChat();
  const models = useQuery(modelOptions);
  const ready = useQuery(readyOptions);
  const [panel, setPanel] = useState<Panel>(null);
  const [deleting, setDeleting] = useState<Chat>();
  const [open, setOpen] = useState(() => window.innerWidth >= 768);
  const [modelId, setModelId] = useState(() => localStorage.getItem("model"));
  const [thinking, setThinking] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const model = models.data?.find((m) => m.id === modelId) ?? models.data?.[0];
  const busy = chat.send.isPending;
  function select(id: string) {
    localStorage.setItem("model", id);
    setModelId(id);
    setThinking(false);
  }
  function choose(c?: Chat) {
    chat.select(c);
    if (window.innerWidth < 768) setOpen(false);
    input.current?.focus();
  }
  function close() {
    setPanel(null);
    input.current?.focus();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (panel) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n" && !busy) {
        e.preventDefault();
        choose();
      }
      if (e.key === "Escape") {
        if (busy) void chat.stop();
        else if (innerWidth < 768) setOpen(false);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const failed = [models, ready, chat.history].find((q) => q.isError);
  if (failed)
    return (
      <main className="grid min-h-dvh place-content-center gap-4 text-center">
        <h1 className="font-display text-2xl">Couldn’t open Ashkeeper</h1>
        <p role="alert">{String(failed.error)}</p>
        <button className={ACTION} onClick={() => location.reload()}>
          Try again
        </button>
      </main>
    );
  if (!models.data || !chat.history.data || ready.data === undefined)
    return (
      <main
        className="grid min-h-dvh place-content-center text-muted"
        role="status"
      >
        Opening your library…
      </main>
    );
  const manage = () => setPanel("models");
  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar
        open={open}
        collapse={() => setOpen(false)}
        chats={chat.history.data}
        active={chat.active?.id}
        busy={busy}
        panel={setPanel}
        select={choose}
        remove={(c) => {
          setDeleting(c);
          setPanel("delete");
        }}
      />
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-1 px-4">
          {!open && (
            <>
              <button
                className={ICON}
                title="Show sidebar"
                aria-label="Show sidebar"
                onClick={() => setOpen(true)}
              >
                <PanelLeft size={18} />
              </button>
              <button
                className={ICON}
                title="New chat"
                aria-label="New chat"
                onClick={() => choose()}
                disabled={busy}
              >
                <SquarePen size={18} />
              </button>
            </>
          )}
          <ModelMenu
            models={models.data}
            selected={model}
            select={select}
            manage={manage}
            busy={busy}
          />
          <span
            title="Chats are stored on this device"
            className="ml-auto flex shrink-0 items-center gap-1.5 pr-2 text-caption text-muted"
          >
            <ShieldCheck size={16} />
            Local only
          </span>
        </header>
        {chat.active && (
          <MessageList
            messages={chat.active.messages}
            key={chat.active.id}
            busy={busy}
          />
        )}
        <div
          className={
            chat.active
              ? "max-h-[55%] overflow-auto px-6 pt-3 pb-6"
              : "flex min-h-0 flex-1 flex-col overflow-auto px-6 pb-16"
          }
        >
          <div
            className={
              "mx-auto w-full max-w-3xl " + (!chat.active ? "my-auto" : "")
            }
          >
            {!chat.active && <Welcome />}
            {chat.error && (
              <p role="alert" className="mb-3 text-sm text-danger">
                {chat.error}
              </p>
            )}
            <Composer
              text={chat.text}
              change={chat.setText}
              input={input}
              busy={busy}
              file={chat.file}
              attach={chat.setFile}
              cinder={chat.cinder}
              clear={() => chat.setCinder(null)}
              model={model}
              ready={ready.data}
              manage={manage}
              thinking={thinking}
              think={setThinking}
              stop={chat.stop}
              send={() => model && chat.send.mutate({ model, thinking })}
            />
            {!chat.active && (
              <Starters
                select={(c) => {
                  chat.setCinder(c);
                  if (!chat.text.trim()) chat.setText(c.starter);
                  input.current?.focus();
                }}
              />
            )}
          </div>
        </div>
      </main>
      {panel === "models" && (
        <Library
          models={models.data}
          selected={model}
          select={select}
          ready={ready.data}
          close={close}
        />
      )}
      {panel === "cinders" && (
        <Cinders
          selected={chat.cinder}
          close={close}
          select={(c) => {
            chat.setCinder(c);
            close();
          }}
        />
      )}
      {panel === "delete" && deleting && (
        <Sheet
          title="Delete chat?"
          description={
            "This removes “" +
            deleting.title +
            "” and its messages from your history."
          }
          close={close}
        >
          <div className="flex justify-end gap-4">
            <button className={BUTTON + " px-3"} onClick={close}>
              Cancel
            </button>
            <button
              disabled={chat.erase.isPending}
              className={ACTION + " bg-danger!"}
              onClick={() =>
                chat.erase.mutate(deleting.id, { onSuccess: close })
              }
            >
              Delete chat
            </button>
          </div>
          {chat.erase.isError && (
            <p role="alert" className="text-sm text-danger">
              {String(chat.erase.error)}
            </p>
          )}
        </Sheet>
      )}
    </div>
  );
}
