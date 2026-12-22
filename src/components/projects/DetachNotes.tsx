import { useQuery, useMutation } from "@tanstack/react-query";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { AppWindow } from "lucide-react";
import { BUTTON } from "../../lib/constants/styles";

export function useDetached(id: string) {
  const query = useQuery({
    queryKey: ["notepad-project"],
    queryFn: () => invoke<string | null>("notepad_project"),
    enabled: isTauri(),
    staleTime: 0,
  });
  return query.data === id;
}
export function DetachNotes({ id }: { id: string }) {
  const active = useDetached(id);
  const open = useMutation({
    mutationFn: () => invoke("open_notepad", { project: id }),
  });
  if (!isTauri()) return null;
  return (
    <>
      <button
        className={BUTTON + " min-h-control text-ember"}
        title="Edit notes, prompts and the creative board in a separate window"
        disabled={open.isPending}
        onClick={() => open.mutate()}
      >
        <AppWindow size={16} />
        {active ? "Show workspace window" : "Detach workspace"}
      </button>
      {open.error && <p role="alert">{String(open.error)}</p>}
    </>
  );
}
