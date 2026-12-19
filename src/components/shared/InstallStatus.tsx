import {
  CircleCheck,
  CircleMinus,
  CircleArrowDown,
  LoaderCircle,
} from "lucide-react";

const marks = {
  Installed: [CircleCheck, "text-success"],
  Missing: [CircleArrowDown, "text-ember"],
  Unavailable: [CircleMinus, "text-muted"],
  Checking: [LoaderCircle, "text-muted motion-safe:animate-spin"],
  Downloading: [LoaderCircle, "text-ember motion-safe:animate-spin"],
} as const;

export default function InstallStatus({
  state,
}: {
  state: keyof typeof marks;
}) {
  const [Icon, style] = marks[state];
  return (
    <span
      role="img"
      aria-label={state}
      title={state}
      className={"inline-flex shrink-0 " + style}
    >
      <Icon aria-hidden="true" size={18} />
    </span>
  );
}

export function InstallSummary({
  installed,
  missing,
  unavailable = 0,
}: {
  installed: number;
  missing: number;
  unavailable?: number;
}) {
  const counts = {
    Installed: installed,
    Missing: missing,
    Unavailable: unavailable,
  };
  return (
    <span
      role="status"
      className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted tabular-nums"
    >
      {(["Installed", "Missing", "Unavailable"] as const).map(
        (state) =>
          counts[state] > 0 && (
            <span key={state} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="flex">
                <InstallStatus state={state} />
              </span>
              {counts[state]} {state.toLowerCase()}
            </span>
          ),
      )}
    </span>
  );
}
