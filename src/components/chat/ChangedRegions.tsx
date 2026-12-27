import { BUTTON } from "../../lib/constants/styles";
import type { Box } from "../../lib/utils/screenCapture";
import type { ScreenChange } from "../../lib/utils/screenChanges";

export default function ChangedRegions({
  change,
  box,
  select,
}: {
  change: ScreenChange;
  box?: Box;
  select: (area: Box) => void;
}) {
  const { regions } = change;
  if (regions.length < 2) return null;
  const i = box ? regions.indexOf(box) : -1;
  const button = BUTTON + " min-h-control text-ember";
  return (
    <section
      aria-label="Changed areas"
      className="flex flex-wrap gap-x-3 items-center text-sm"
    >
      <span aria-live="polite">
        {i < 0
          ? regions.length + " suggested areas"
          : "Area " + (i + 1) + " of " + regions.length}
      </span>
      <button
        type="button"
        className={button}
        onClick={() => select(regions[i <= 0 ? regions.length - 1 : i - 1])}
      >
        Previous change
      </button>
      <button
        type="button"
        className={button}
        onClick={() => select(regions[(i + 1) % regions.length])}
      >
        Next change
      </button>
      <button
        type="button"
        className={button}
        onClick={() => select(change.box)}
      >
        All changes
      </button>
    </section>
  );
}
