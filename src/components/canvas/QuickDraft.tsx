import { CircleHelp } from "lucide-react";
import { useId, useRef, useEffect, useState } from "react";
import { CHECKBOX, ICON } from "../../lib/constants/styles";

export default function QuickDraft({
  checked,
  change,
}: {
  checked: boolean;
  change: (value: boolean) => void;
}) {
  const id = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"preview" | "pinned" | null>(null);
  function preview() {
    setMode((current) => current ?? "preview");
  }
  useEffect(() => {
    if (!mode) return;
    function outside(e: PointerEvent) {
      if (!anchor.current?.contains(e.target as Node)) setMode(null);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setMode(null);
      }
    }
    window.addEventListener("keydown", escape, true);
    document.addEventListener("pointerdown", outside, true);
    return () => {
      window.removeEventListener("keydown", escape, true);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [mode]);
  return (
    <div className="relative flex items-center gap-1">
      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <input
          type="checkbox"
          className={CHECKBOX}
          checked={checked}
          onChange={(e) => change(e.target.checked)}
        />
        Quick draft <span className="text-caption text-muted">· 4 steps</span>
      </label>
      <div
        ref={anchor}
        onMouseLeave={() =>
          setMode((current) => (current === "preview" ? null : current))
        }
      >
        <button
          type="button"
          className={ICON}
          aria-label="What does 4 steps mean?"
          aria-describedby={mode ? id : undefined}
          onMouseEnter={preview}
          onFocus={preview}
          onBlur={() => setMode(null)}
          onClick={() =>
            setMode((current) => (current === "pinned" ? null : "pinned"))
          }
        >
          <CircleHelp size={16} />
        </button>
        {mode && (
          <div
            role="tooltip"
            id={id}
            className="absolute inset-x-0 bottom-full z-10 rounded-xl border border-edge bg-raised p-4 text-caption text-muted shadow-xl"
          >
            <strong className="block mb-1 text-sm text-ink">
              Four passes instead of six
            </strong>
            Each step refines the image. Quick draft takes fewer steps and
            follows the prompt more loosely. Use it to try a layout, then turn
            it off for finer detail. Either way, you get a 512 × 512 image.
          </div>
        )}
      </div>
    </div>
  );
}
