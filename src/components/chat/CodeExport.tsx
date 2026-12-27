import type { Evidence } from "../../lib/utils/codeEvidence";
import { patchName } from "../../lib/utils/codeDiff";
import { useMutation } from "@tanstack/react-query";
import { ACTION } from "../../lib/constants/styles";
import type { Source } from "../../lib/utils/codeSource";
import type { Edit } from "../../lib/utils/codeEdits";
import { exportFile } from "../../lib/utils/export";

export default function CodeExport({
  file,
  edits,
  proof,
  disabled,
}: {
  file: Source;
  edits: Edit[];
  proof?: Evidence;
  disabled: boolean;
}) {
  const save = useMutation({
    gcTime: 0,
    mutationFn: async ({
      items,
      evidence,
    }: {
      items: Edit[];
      evidence?: Evidence;
    }) => {
      const { codeBundle } = await import("../../lib/utils/codeBundle");
      return exportFile("zip", codeBundle(file, items, evidence));
    },
  });
  return (
    <>
      <p className="text-caption text-muted">
        The ZIP contains the full revised source as revised.txt and the
        filename, selected edits and checks in changes.json. Review changes.diff
        against <code className="wrap-anywhere">{patchName(file.name)}</code>{" "}
        before applying it elsewhere.
        {proof &&
          " The report includes the acceptance count and any module notes. Rule text stays out of the report."}
      </p>
      <button
        type="button"
        className={ACTION}
        disabled={disabled || save.isPending}
        onClick={() => save.mutate({ items: edits, evidence: proof })}
      >
        Save revised copy as ZIP
      </button>
      {save.variables?.items === edits &&
        save.variables.evidence === proof &&
        (save.error ? (
          <p role="alert">{String(save.error)}</p>
        ) : (
          save.isSuccess && (
            <p role="status">
              {save.data ? "Saved revised copy." : "Save cancelled."}
            </p>
          )
        ))}
    </>
  );
}
