import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { BUTTON } from "../../lib/constants/styles";
import type { Picture } from "../../lib/types/chat";

export default function PairView({
  active,
  previous,
  currentModel,
  chat,
  source,
  prompt,
}: {
  active: boolean;
  previous: Picture;
  currentModel?: string;
  chat: string;
  source: string;
  prompt: string;
}) {
  const [mode, show] = useState<"Both" | "Earlier" | "Current">("Both");
  const earlier = useQuery({
    // Disconnect when the card scrolls away so we can drop both full images.
    enabled: active,
    queryKey: [
      active ? "earlier-image" : "unloaded-earlier",
      chat,
      previous.id,
    ],
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const image =
        previous.png ??
        (await invoke<string>("chat_image", { chat, id: previous.id }));
      if (!image) throw Error("Image unavailable");
      return image;
    },
  });
  const a = earlier.data
    ? "data:image/png;base64," + earlier.data
    : previous.thumb;
  return (
    <section aria-label="Compare drawings" className="space-y-2">
      <div
        role="group"
        aria-label="Comparison view"
        className="flex flex-wrap gap-1"
      >
        {(["Both", "Earlier", "Current"] as const).map((label) => (
          <button
            key={label}
            type="button"
            autoFocus={label === "Both"}
            className={
              BUTTON +
              " min-h-control px-2 text-muted aria-pressed:bg-hover aria-pressed:text-ember"
            }
            aria-pressed={mode === label}
            onClick={() => show(label)}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        className={
          mode === "Both" ? "grid grid-cols-2 gap-3" : "grid grid-cols-1"
        }
      >
        {mode !== "Current" && (
          <figure className="min-w-0">
            {a && (
              <img
                className="w-full object-contain rounded-lg"
                decoding="async"
                src={a}
                alt={previous.canvas?.prompt || previous.name}
              />
            )}
            <figcaption className="text-caption text-muted">
              Earlier
              {previous.canvas?.scene?.model_name &&
                " · " + previous.canvas.scene.model_name}
              {earlier.error ? (a ? " · Preview only" : " · Unavailable") : ""}
            </figcaption>
          </figure>
        )}
        {mode !== "Earlier" && (
          <figure className="min-w-0">
            <img
              className="w-full object-contain rounded-lg"
              decoding="async"
              src={source}
              alt={prompt}
            />
            <figcaption className="text-caption text-muted">
              Current{currentModel && " · " + currentModel}
            </figcaption>
          </figure>
        )}
      </div>
    </section>
  );
}
