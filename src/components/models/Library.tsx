import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Download, FolderOpen } from "lucide-react";
import { addModel, download, modelOptions } from "../../lib/queries/desktop";
import { ACTION, ROW } from "../../lib/constants/styles";
import { label, size } from "../../lib/utils/models";
import type { Model } from "../../lib/types/chat";
import Sheet from "../shared/Sheet";
export default function Library({
  models,
  selected,
  select,
  close,
  ready,
}: {
  models: Model[];
  selected?: Model;
  select: (id: string) => void;
  close: () => void;
  ready: boolean;
}) {
  const client = useQueryClient();
  const [progress, setProgress] = useState(0);
  const task = useMutation({
    mutationFn: (op: "download" | "add") =>
      op === "download" ? download(setProgress) : addModel(),
    onSuccess: async (id) => {
      if (id) {
        await client.invalidateQueries({ queryKey: modelOptions.queryKey });
        select(id);
        close();
      }
    },
  });
  return (
    <Sheet
      title="Model library"
      description="Choose one model at a time. Added files stay in their original folder."
      close={() => {
        if (!task.isPending) close();
      }}
    >
      {!ready && (
        <p role="alert" className="mb-4 text-sm text-danger">
          Install llama.cpp with llama-server on your PATH, then restart
          Ashkeeper.
        </p>
      )}
      {models.map((m) => (
        <button
          key={m.id}
          title={m.name}
          disabled={task.isPending}
          onClick={() => {
            select(m.id);
            close();
          }}
          className={ROW + " mb-1 py-2"}
        >
          <span className="truncate">{label(m.name)}</span>
          <span className="ml-auto shrink-0 text-caption text-muted tabular-nums">
            {size(m.size)}
          </span>
          {selected?.id === m.id && <Check size={16} className="text-ember" />}
        </button>
      ))}
      <button
        disabled={task.isPending}
        onClick={() => task.mutate("add")}
        className={ROW + " mt-2 text-ember!"}
      >
        <FolderOpen size={17} />
        Add a GGUF file
      </button>
      {!models.some((m) => m.name === "Qwen3.5-2B-Q4_K_M") && (
        <div className="mt-4 border-t border-edge pt-4">
          <h3 className="font-medium">Qwen 3.5 2B</h3>
          <p className="mt-1 mb-4 text-sm text-muted">
            A small model for general chat. One download from Unsloth on Hugging
            Face, then it works offline.
          </p>
          <button
            disabled={task.isPending}
            className={ACTION}
            onClick={() => {
              setProgress(0);
              task.mutate("download");
            }}
          >
            <Download size={16} />
            {task.isPending && task.variables === "download"
              ? size(progress) + " of 1.28 GB"
              : "Download 1.28 GB"}
          </button>
        </div>
      )}
      {task.isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {String(task.error)}
        </p>
      )}
    </Sheet>
  );
}
