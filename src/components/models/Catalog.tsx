import { referenceTime } from "../../lib/constants/imageBenchmarks";
import { Channel, invoke } from "@tauri-apps/api/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Download, ChevronRight } from "lucide-react";
import { ACTION, ROW, FIELD } from "../../lib/constants/styles";
import { size } from "../../lib/utils/models";
type Item = { id: string; title: string; bytes: number };
export default function Catalog({
  image = false,
  lora = false,
  installed,
}: {
  image?: boolean;
  lora?: boolean;
  installed: string[];
}) {
  const art = image || lora;
  const client = useQueryClient();
  const [query, setQuery] = useState("");
  const [progress, setProgress] = useState(0);
  const projects = useMutation({
    mutationFn: (query: string) =>
      invoke<Item[]>("hub_search", {
        query,
        source: image ? "image" : lora ? "lora" : "hf",
      }),
  });
  const files = useMutation({
    mutationFn: (query: string) =>
      invoke<Item[]>("hub_search", { query, source: "files" }),
  });
  const download = useMutation({
    mutationFn: async (id: string) => {
      setProgress(0);
      const channel = new Channel<number>();
      channel.onmessage = setProgress;
      await invoke("hub_download", { id, progress: channel });
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: [art ? "canvas" : "models"] }),
  });
  const results = files.isIdle ? projects : files;
  const provider = art ? "Civitai" : "Hugging Face";
  const error = download.error || results.error;
  return (
    <section className="mt-4">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          files.reset();
          download.reset();
          projects.mutate(query);
        }}
      >
        <input
          className={FIELD}
          aria-label={"Search " + provider}
          maxLength={180}
          placeholder={
            image
              ? "Illustration, realistic…"
              : lora
                ? "Pixel art, watercolor…"
                : "SmolLM, Gemma…"
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          className={ACTION}
          disabled={
            results.isPending || download.isPending || (!art && !query.trim())
          }
        >
          {art && !query.trim() ? "Browse" : "Search"}
        </button>
      </form>
      <p className="mt-2 text-caption text-muted">
        Search sends your query to {provider}.{" "}
        {image
          ? "SD 1.5 models for 8 GB Macs. Allow about a minute per image as a rough guide."
          : lora
            ? "SD 1.5 add-ons up to 256 MB."
            : "Single GGUF files up to 8 GB. Choose a size that fits your memory."}
      </p>
      {!files.isIdle && (
        <button
          className={ROW + " mt-2 text-ember!"}
          disabled={download.isPending}
          onClick={() => {
            files.reset();
            download.reset();
          }}
        >
          Back to results
        </button>
      )}
      {results.isPending && <p role="status">Searching…</p>}
      {error && (
        <p role="alert" className="mt-2 text-danger text-sm">
          {String(error)}
        </p>
      )}
      {results.data?.length === 0 && (
        <p className="mt-3 text-sm">
          No matching downloads. Try a different name.
        </p>
      )}
      {results.data?.map((item) => {
        const local = installed.includes(
          image
            ? "sd15-" + item.id
            : lora
              ? "addon-" + item.id
              : item.title.replace(/\.gguf$/i, ""),
        );
        const active = download.isPending && download.variables === item.id;
        return (
          <button
            key={item.title + item.id}
            className={ROW + " mt-1 py-2 text-left"}
            disabled={local || download.isPending}
            onClick={() =>
              item.bytes ? download.mutate(item.id) : files.mutate(item.title)
            }
          >
            <span className="min-w-0 flex-1 wrap-anywhere">
              {item.title}
              {image && (
                <span className="block text-caption text-muted">
                  SD 1.5 LoRAs ·{" "}
                  {referenceTime("sd15-" + item.id) ??
                    (item.bytes > 2200000000
                      ? "Higher memory use · Estimated"
                      : "Likely to fit in 8 GB · Estimated")}
                </span>
              )}
            </span>
            {!item.bytes ? (
              <ChevronRight size={16} />
            ) : local ? (
              "Installed"
            ) : (
              <span className="flex items-center gap-1 text-ember text-caption">
                <Download size={15} />
                {active
                  ? Math.floor((progress / item.bytes) * 100) + "%"
                  : size(item.bytes)}
              </span>
            )}
          </button>
        );
      })}
    </section>
  );
}
