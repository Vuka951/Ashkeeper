import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Variant } from "../constants/downloads";
import { addModel, download, modelOptions } from "./desktop";

export function useModelInstall(onSelect: (id: string) => void) {
  const client = useQueryClient();
  const [progress, setProgress] = useState(0);
  const background = useRef(false);
  const task = useMutation({
    mutationFn: (variant: Variant | "add") =>
      variant === "add" ? addModel() : download(variant, setProgress),
    onSuccess: async (id) => {
      if (!id) return;
      await Promise.all([
        client.invalidateQueries({ queryKey: modelOptions.queryKey }),
        client.invalidateQueries({ queryKey: ["model-assets"] }),
      ]);
      if (!background.current) onSelect(id);
    },
  });
  return {
    active: task.isPending ? task.variables : undefined,
    progress,
    error: task.error,
    start(variant: Variant | "add") {
      if (task.isPending) return;
      background.current = false;
      setProgress(0);
      task.mutate(variant);
    },
    dismiss() {
      if (task.isPending) background.current = true;
      else task.reset();
    },
  };
}

export type ModelInstall = ReturnType<typeof useModelInstall>;
