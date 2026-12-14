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
    mutationFn: (op: "2B" | "4B" | "add") =>
      op === "add" ? addModel() : download(op, setProgress),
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
      description="Download once from Hugging Face, then chat offline. Files you add yourself stay where they are."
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
      {(["2B", "4B"] as const).map((variant) => {
        if (models.some((m) => m.name === "Qwen3.5-" + variant + "-Q4_K_M"))
          return null;
        const small = variant === "2B";
        const amount = small ? "1.28 GB" : "2.74 GB";
        const active = task.isPending && task.variables === variant;
        return (
          <div key={variant} className="mt-4 border-t border-edge pt-4">
            <h3 className="font-medium">Qwen 3.5 {variant}</h3>
            <p className="my-2 text-sm text-muted">
              {small
                ? "Start here on an 8 GB laptop. Good for quick questions and drafts."
                : "Try this for longer explanations and code. It uses more memory and replies more slowly."}
            </p>
            <button
              disabled={task.isPending}
              className={ACTION}
              onClick={() => {
                setProgress(0);
                task.mutate(variant);
              }}
            >
              <Download size={16} />
              {active ? size(progress) + " of " + amount : "Download " + amount}
            </button>
          </div>
        );
      })}
      {task.isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {String(task.error)}
        </p>
      )}
    </Sheet>
  );
}
