import { enqueue } from "../../lib/queries/downloads";
import { referenceTime } from "../../lib/constants/imageBenchmarks";
import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Download, ChevronRight } from "lucide-react";
import { ACTION, ROW, FIELD } from "../../lib/constants/styles";
import { size } from "../../lib/utils/models";
type Item = { id: string; title: string; bytes: number };
export default function Catalog({
  chooseFamily = false,
  xl = false,
  image = false,
  lora = false,
  installed,
}: {
  chooseFamily?: boolean;
  xl?: boolean;
  image?: boolean;
  lora?: boolean;
  installed: string[];
}) {
  const art = image || lora;
  const [family, setFamily] = useState(xl ? "SDXL" : "SD 1.5");
  const large = family === "SDXL";
  const prefix = image
    ? large
      ? "sdxl-"
      : "sd15-"
    : large
      ? "xladdon-"
      : "addon-";
  const client = useQueryClient();
  const [query, setQuery] = useState("");
  const [progress, setProgress] = useState(0);
  const projects = useMutation({
    mutationFn: (query: string) =>
      invoke<Item[]>("hub_search", {
        query,
        source: art ? (image ? "image" : "lora") + (large ? "-xl" : "") : "hf",
      }),
  });
  const files = useMutation({
    mutationFn: (query: string) =>
      invoke<Item[]>("hub_search", { query, source: "files" }),
  });
  const download = useMutation({
    mutationFn: async (id: string) => {
      setProgress(0);
      const item = results.data?.find((m) => m.id === id);
      const token = crypto.randomUUID();
      await invoke("hub_pin", { id, token });
      await enqueue(
        "hub_download",
        { id },
        item?.title ?? "Community model",
        item?.bytes ?? 0,
        setProgress,
        undefined,
        { token, bytes: 0, paused: false },
      );
    },
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: [art ? "canvas" : "models"] }),
        client.invalidateQueries({ queryKey: ["model-assets"] }),
      ]),
  });
  const results = files.isIdle ? projects : files;
  const provider = art ? "Civitai" : "Hugging Face";
  const error = download.error || results.error;
  return (
    <section className="mt-4">
      {(image || (chooseFamily && lora)) && (
        <select
          aria-label="Model family"
          className={FIELD + " mb-2"}
          value={family}
          disabled={results.isPending || download.isPending}
          onChange={(e) => {
            setFamily(e.target.value);
            projects.reset();
            download.reset();
          }}
        >
          <option value="SD 1.5">SD 1.5 · 512 × 512</option>
          <option value="SDXL">SDXL · 1024 × 1024</option>
        </select>
      )}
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
          ? large
            ? "SDXL needs more memory and takes longer to render."
            : "Larger models may need more memory."
          : lora
            ? "Showing " + family + " add-ons."
            : "Allow memory for the model and your conversation."}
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
          art ? prefix + item.id : item.title.replace(/\.gguf$/i, ""),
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
                  {family} LoRAs
                  {referenceTime(prefix + item.id) &&
                    " · " + referenceTime(prefix + item.id)}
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
