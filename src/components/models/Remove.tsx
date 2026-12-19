import { assetKeys } from "../../lib/queries/useAssets";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Sheet from "../shared/Sheet";
import { ACTION, ROW, ICON } from "../../lib/constants/styles";

export default function Remove({
  id,
  name,
  disabled,
  description,
}: {
  id: string;
  name: string;
  disabled?: boolean;
  description?: string;
}) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () => invoke("remove_model", { id }),
    onSuccess: async () => {
      await Promise.all(
        ["models", "canvas", ...assetKeys].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      setOpen(false);
    },
  });
  function close() {
    if (!remove.isPending) setOpen(false);
  }
  return (
    <>
      <button
        className={ICON}
        title={"Remove " + name}
        aria-label={"Remove " + name}
        disabled={disabled}
        onClick={() => {
          remove.reset();
          setOpen(true);
        }}
      >
        <Trash2 size={16} />
      </button>
      {open && (
        <Sheet
          title="Remove from library?"
          description={
            description ??
            "This deletes the downloaded file. For linked or imported models, the original stays where it is. Your chats stay here."
          }
          close={close}
        >
          <p className="mb-5 wrap-anywhere">{name}</p>
          {remove.error && (
            <p role="alert" className="text-sm text-danger">
              {String(remove.error)}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button className={ROW + " w-auto!"} onClick={close}>
              Cancel
            </button>
            <button
              disabled={remove.isPending}
              className={ACTION}
              onClick={() => remove.mutate()}
            >
              Remove
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
