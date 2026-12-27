import { useMutation } from "@tanstack/react-query";
import { ACTION } from "../../lib/constants/styles";
import type { FilePatch } from "../../lib/utils/patchReview";
import type { SourceCopy } from "../../lib/utils/patchCopy";
import { exportFile } from "../../lib/utils/export";
export default function PatchSave({
  file,
  base,
  parts,
}: {
  file: FilePatch;
  base: SourceCopy;
  parts: ReadonlySet<number>;
}) {
  const save = useMutation({
    gcTime: 0,
    mutationFn: async (current: ReadonlySet<number>) => {
      const { patchArchive } = await import("../../lib/utils/patchReport");
      return exportFile("zip", patchArchive(file, base, current));
    },
  });
  return (
    <>
      <p className="text-muted">
        Includes the complete revised text and source path. Review before
        sharing.
      </p>
      <button
        type="button"
        className={ACTION}
        disabled={save.isPending}
        onClick={() => save.mutate(parts)}
      >
        Save reviewed ZIP
      </button>
      {save.variables === parts && save.error && (
        <p role="alert">{String(save.error)}</p>
      )}
      {save.variables === parts && save.isSuccess && (
        <p role="status">{save.data ? "Saved copy." : "Save cancelled."}</p>
      )}
    </>
  );
}
