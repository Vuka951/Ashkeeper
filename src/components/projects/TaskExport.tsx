import { useMutation } from "@tanstack/react-query";
import { BUTTON } from "../../lib/constants/styles";
import { exportFile } from "../../lib/utils/export";
import { taskDraft, taskMarkdown } from "../../lib/utils/taskBrief";
import type { ProjectTask } from "../../lib/utils/projectTasks";

export default function TaskExport({
  tasks,
  insert,
}: {
  tasks: ProjectTask[];
  insert: (text: string) => void;
}) {
  const save = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: () => exportFile("md", taskMarkdown(tasks)),
  });
  const draft = taskDraft(tasks);
  if (!tasks.length) return null;
  return (
    <div className="space-y-1">
      <div className="flex items-center flex-wrap gap-x-4">
        <button
          className={BUTTON + " text-ember min-h-control"}
          disabled={save.isPending}
          title="Add a planning request to your chat draft without sending"
          onClick={() => insert(draft.text)}
        >
          Draft plan ·{" "}
          {draft.count === tasks.length ? draft.count : "first " + draft.count}
        </button>
        <button
          className={BUTTON + " text-ember min-h-control"}
          disabled={save.isPending}
          onClick={() => save.mutate()}
        >
          Save Markdown · {tasks.length}
        </button>
      </div>
      <p className="text-caption text-muted">
        Uses the matching tasks in this view. Conversation links stay private.
      </p>
      {save.data && <p role="status">Checklist saved.</p>}
      {save.error && <p role="alert">{String(save.error)}</p>}
    </div>
  );
}
