import { useRef, useState } from "react";
import type { FilePatch } from "../../lib/utils/patchReview";
import { checkCopy, readOriginal } from "../../lib/utils/patchCopy";
import { BUTTON } from "../../lib/constants/styles";

export default function PatchCopy({ file }: { file: FilePatch }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, report] = useState("");
  const [reading, load] = useState(false);
  async function check(original: File) {
    load(true);
    try {
      const copy = await readOriginal(original);
      checkCopy(file, copy);
      report(
        "All original lines in the patch match. Other lines were not checked.",
      );
    } catch (error) {
      report(String(error));
    } finally {
      load(false);
    }
  }
  return (
    <div>
      <input
        aria-label={"Choose original for " + file.name}
        hidden
        type="file"
        ref={input}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (f) void check(f);
        }}
      />
      <button
        className={BUTTON + " text-ember min-h-control"}
        type="button"
        disabled={reading}
        onClick={() => input.current?.click()}
      >
        {reading ? "Checking…" : "Check against original"}
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
