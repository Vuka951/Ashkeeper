import { usePanelWidth } from "./usePanelWidth";
import { useEffect, createContext, useContext, useState } from "react";
export const ToolDock = createContext(false);
export const InlineSheet = createContext(false);
import Downloads from "../models/Downloads";
import * as Dialog from "@radix-ui/react-dialog";
import { CircleHelp, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { ICON } from "../../lib/constants/styles";
export default function Sheet({
  title,
  description,
  close,
  children,
  wide = false,
  full = false,
}: {
  title: string;
  description: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  full?: boolean;
}) {
  const reduced = useReducedMotion();
  const inline = useContext(InlineSheet);
  const docked = useContext(ToolDock);
  const { panel, width, divider } = usePanelWidth(docked && !inline);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    if (!docked || inline) return;
    function closeFromPage(e: KeyboardEvent) {
      if (
        e.key === "Escape" &&
        !e.defaultPrevented &&
        e.target === document.body &&
        !document.querySelector('[aria-modal="true"],[role="menu"]')
      )
        close();
    }
    window.addEventListener("keydown", closeFromPage);
    return () => window.removeEventListener("keydown", closeFromPage);
  }, [close, docked, inline]);
  if (docked && !inline)
    return (
      <ToolDock.Provider value={false}>
        {divider}
        <aside
          ref={panel}
          data-split={width ? true : undefined}
          style={width ? { width } : undefined}
          role="dialog"
          aria-modal={false}
          aria-label={title}
          className="tool-dock min-w-0 flex-1 border-l border-line bg-raised px-5 pb-6 text-ink overflow-y-auto data-split:flex-none"
          onKeyDown={(e) => {
            if (
              e.key === "Escape" &&
              !e.defaultPrevented &&
              e.currentTarget.contains(e.target as Node)
            ) {
              e.stopPropagation();
              close();
            }
          }}
        >
          <header className="sticky top-0 z-10 flex items-center justify-between bg-raised py-3 mb-2">
            <h2 className="font-display text-xl font-semibold">{title}</h2>
            <div className="flex items-center gap-1">
              {title !== "Downloads" && <Downloads />}
              <button
                className={ICON}
                title={description}
                aria-label="About this panel"
                aria-expanded={help}
                onClick={() => setHelp(!help)}
              >
                <CircleHelp size={17} />
              </button>
              <button
                autoFocus
                className={ICON}
                title="Close"
                aria-label="Close"
                onClick={close}
              >
                <X size={18} />
              </button>
            </div>
          </header>
          {help && <p className="mb-4 text-sm text-muted">{description}</p>}
          {children}
        </aside>
      </ToolDock.Provider>
    );
  if (inline)
    return (
      <InlineSheet.Provider value={false}>
        <section aria-label={title} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl" title={description}>
              {title}
            </h2>
            <button
              className={ICON}
              title="Close"
              aria-label="Close"
              onClick={close}
            >
              <X size={18} />
            </button>
          </div>
          {children}
        </section>
      </InlineSheet.Provider>
    );
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-black/55" />
        <Dialog.Content
          className={
            "fixed left-1/2 z-40 -translate-x-1/2 outline-none " +
            (full
              ? "top-0 w-full"
              : wide
                ? "top-[7dvh] w-[min(94%,56rem)] [@media(max-height:600px)]:top-3"
                : "top-1/2 -translate-y-1/2 w-[min(90%,30rem)]")
          }
        >
          <motion.div
            initial={reduced ? false : { scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className={
              full
                ? "h-dvh overflow-auto bg-raised p-5 text-ink"
                : "max-h-[86dvh] overflow-auto rounded-2xl border border-edge bg-raised p-6 text-ink shadow-xl [@media(max-height:600px)]:max-h-[calc(100dvh-1.5rem)] [@media(max-height:600px)]:py-4"
            }
          >
            <div className="flex items-center justify-between">
              <Dialog.Title className="font-display text-2xl font-semibold">
                {title}
              </Dialog.Title>
              <div className="flex items-center gap-1">
                {title !== "Downloads" && <Downloads />}
                <Dialog.Close className={ICON} aria-label="Close" title="Close">
                  <X size={18} />
                </Dialog.Close>
              </div>
            </div>
            <Dialog.Description className="mt-1 mb-5 text-sm text-muted [@media(max-height:600px)]:mb-3">
              {description}
            </Dialog.Description>
            {children}
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
