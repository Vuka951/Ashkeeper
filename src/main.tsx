import { Audience } from "./components/projects/Audience";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { flushWork } from "./lib/queries/work";
import { flushDrafts } from "./lib/queries/privateDrafts";
import { appearance, preference } from "./components/shared/Appearance";
import { useEffect, useState } from "react";
import { Vault } from "./components/shared/Vault";
import { restoreDownloads } from "./lib/queries/downloads";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/source-serif-4";
import "./globals.css";
import App from "./App";
const client = new QueryClient({
  defaultOptions: {
    // These calls go to the local desktop app. Only the native downloader needs the network.
    mutations: { networkMode: "always" },
    queries: {
      networkMode: "always",
      retry: false,
      staleTime: Infinity,
      refetchOnWindowFocus: false,
    },
  },
});
appearance();
matchMedia("(prefers-color-scheme: light)").addEventListener(
  "change",
  appearance,
);
function Desktop() {
  const [reduce, set] = useState(preference("motion") === "Reduced");
  useEffect(() => {
    const apply = () => set(preference("motion") === "Reduced");
    window.addEventListener("appearance", apply);
    return () => window.removeEventListener("appearance", apply);
  }, []);
  return (
    <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <Vault>
        <App />
      </Vault>
    </MotionConfig>
  );
}
const audience = location.search.includes("audience");
if (!audience) restoreDownloads(() => void client.invalidateQueries());
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      {audience ? <Audience /> : <Desktop />}
    </QueryClientProvider>
  </StrictMode>,
);

if (isTauri() && !location.search.includes("audience")) {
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
