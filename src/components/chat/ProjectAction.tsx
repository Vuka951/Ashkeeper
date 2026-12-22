import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { projectOptions, type Project } from "../../lib/queries/projects";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import Sheet from "../shared/Sheet";

export default function ProjectAction({
  initial,
  close,
  created,
}: {
  initial: string;
  close: () => void;
  created: (id: string) => void;
}) {
  const client = useQueryClient();
  const [name, rename] = useState(initial);
  const [instructions, edit] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const existing = await client.fetchQuery({
        ...projectOptions,
        staleTime: 0,
      });
      const key = name.trim().toLowerCase();
      if (
        !key ||
        key === "general chats" ||
        existing.some((p) => p.name.toLowerCase() === key)
      )
        throw Error("Choose a different project name.");
      const project: Project = {
        id: crypto.randomUUID(),
        name: name.trim(),
        instructions: instructions.trim(),
        shelves: [],
        canvas: "",
        studio: "",
      };
      await invoke("save_project", { project });
      client.setQueryData(projectOptions.queryKey, [project, ...existing]);
      return project.id;
    },
    onSuccess: created,
  });
  return (
    <Sheet
      title="Create project"
      description="Start a new chat in this project. Your existing chats stay where they are. This project will be saved locally."
      close={() => {
        if (!save.isPending) close();
      }}
    >
      <form
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (!save.isPending && name.trim()) save.mutate();
        }}
      >
        <label className="block">
          Project name
          <input
            className={LABELED_FIELD}
            maxLength={70}
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        <label className="block">
          Shared instructions (optional)
          <textarea
            className={LABELED_FIELD}
            maxLength={1200}
            value={instructions}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        {save.error && <p role="alert">{String(save.error)}</p>}
        <div className="flex gap-4">
          <button className={ACTION} disabled={!name.trim() || save.isPending}>
            Create project
          </button>
          <button
            type="button"
            className={BUTTON}
            disabled={save.isPending}
            onClick={close}
          >
            Cancel
          </button>
        </div>
      </form>
    </Sheet>
  );
}
