import { useState } from "react";
import { visibleCharacters } from "../../lib/utils/patchChecks";
import { BUTTON } from "../../lib/constants/styles";

export default function TableCell({ value }: { value: string }) {
  const [expanded, show] = useState(false);
  if (value.length <= 128) return visibleCharacters(value);
  const prefix = value.slice(0, 128).replace(/[\ud800-\udbff]$/, "");
  return (
    <>
      {expanded ? visibleCharacters(value) : visibleCharacters(prefix) + "…"}{" "}
      <button
        type="button"
        className={BUTTON + " text-ember min-h-control"}
        aria-expanded={expanded}
        onClick={() => show(!expanded)}
      >
        {expanded ? "Collapse cell" : "Show full cell"}
      </button>
    </>
  );
}
