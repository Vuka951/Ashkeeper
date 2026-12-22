import { lazy, Suspense } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { flushWork } from "./lib/queries/work";
import { flushDrafts } from "./lib/queries/privateDrafts";
import { appearance } from "./lib/utils/appearance";

import { Vault } from "./components/shared/Vault";
import { restoreDownloads } from "./lib/queries/downloads";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import "@fontsource-variable/dm-sans";
import "@fontsource-variable/source-serif-4";
import "./globals.css";
const DetachedNotes = lazy(() => import("./components/projects/DetachedNotes"));
const Desktop = lazy(() => import("./Desktop"));
const Audience = lazy(() =>
  import("./components/projects/Audience").then(({ Audience }) => ({
    default: Audience,
  })),
);
const client = new QueryClient({
  defaultOptions: {
    // These calls go to the local desktop app. Only the native downloader needs the network.
    // Completed requests can retain an entire chat or media payload. Only
    // collect detached mutations, keeping active requests and observers intact.
    mutations: { networkMode: "always", gcTime: 5000 },
    queries: {
      networkMode: "always",
      retry: false,
      staleTime: Infinity,
      refetchOnWindowFocus: false,
    },
  },
});
// Tauri's native file-drop handler is disabled to keep HTML drags working.
// Don't let a missed drop navigate the app away from an unsaved conversation.
for (const event of ["dragover", "drop"] as const) {
  window.addEventListener(event, (e) => {
    if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
  });
}
appearance();
matchMedia("(prefers-color-scheme: light)").addEventListener(
  "change",
  appearance,
);
const audience = location.search.includes("audience");
const notepad = new URLSearchParams(location.search).has("notepad");
if (!audience && !notepad)
  restoreDownloads(() => void client.invalidateQueries());
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <Suspense
        fallback={
          <div
            role="status"
            className="grid min-h-dvh place-content-center text-sm text-muted"
          >
            Opening Ashkeeper…
          </div>
        }
      >
        {notepad ? (
          <DetachedNotes />
        ) : audience ? (
          <Audience />
        ) : (
          <Vault>
            <Desktop />
          </Vault>
        )}
      </Suspense>
    </QueryClientProvider>
  </StrictMode>,
);

if (isTauri() && !audience && !notepad) {
  void listen("notepad-changed", () => {
    void client.invalidateQueries({ queryKey: ["project-undo-v1"] });
    void client.invalidateQueries({ queryKey: ["notepad-project"] });
    void client.invalidateQueries({ queryKey: ["projects"] });
  });
  void listen("notepad-active", () =>
    window.dispatchEvent(new Event("lock-time")),
  );
  let closing = false;
  void listen("save-before-exit", async () => {
    if (closing) return;
    closing = true;
    try {
      await Promise.all([flushWork(), flushDrafts()]);
    } catch (e) {
      if (
        !window.confirm(
          "Save failed. Quit and lose pending changes? " + String(e),
        )
      ) {
        closing = false;
        return;
      }
    }
    await invoke("exit_ready", { finish: true });
  }).then(() => invoke("exit_ready", { finish: false }));
}
