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
restoreDownloads(() => void client.invalidateQueries());
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user">
        <Vault>
          <App />
        </Vault>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
);
