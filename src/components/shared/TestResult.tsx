import { useState } from "react";
import {
  CircleCheck,
  CircleX,
  CircleMinus,
  CircleDashed,
  CircleAlert,
  LoaderCircle,
  Ear,
  ChevronDown,
  Play,
  RotateCw,
} from "lucide-react";
import type { Result } from "../../lib/utils/offlineTests";
import { ICON, ROW } from "../../lib/constants/styles";

const marks = {
  Passed: [CircleCheck, "text-success"],
  Failed: [CircleX, "text-danger"],
  Skipped: [CircleMinus, "text-muted"],
  Untested: [CircleDashed, "text-muted"],
  Retest: [CircleAlert, "text-ember"],
  Confirm: [Ear, "text-lilac"],
  Running: [LoaderCircle, "text-ember motion-safe:animate-spin"],
} as const;
export type TestState = keyof typeof marks;
export function TestMark({
  state,
  size = 19,
}: {
  state: TestState;
  size?: number;
}) {
  const [Mark, color] = marks[state];
  return (
    <span className="shrink-0" role="img" aria-label={state} title={state}>
      <Mark aria-hidden="true" size={size} className={color} />
    </span>
  );
}
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const time = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" });
const stamp = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "medium",
});
export function TestResult({
  name,
  state,
  saved,
  detail,
  disabled,
  onRun,
}: {
  name: string;
  state: TestState;
  saved?: Result;
  detail: string;
  disabled: boolean;
  onRun: () => void;
}) {
  const [open, toggle] = useState(false);
  const action = (saved ? "Retest " : "Test ") + name.toLowerCase();
  const Run = saved ? RotateCw : Play;
  const showWarning = state === "Failed" || state === "Retest";
  return (
    <div className="border-t border-line" role="group" aria-label={name}>
      <div className="flex items-center gap-2">
        <button
          className={ROW + " min-w-0 flex-1 text-left"}
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          <TestMark state={state} />
          <span className="flex-1 wrap-anywhere">{name}</span>
          {saved && (
            <time
              title={stamp.format(saved.time)}
              dateTime={new Date(saved.time).toISOString()}
              className="shrink-0 text-caption font-normal tabular-nums text-muted"
            >
              {date.format(saved.time) === date.format(Date.now())
                ? time.format(saved.time)
                : date.format(saved.time)}
            </time>
          )}
          <ChevronDown
            aria-hidden="true"
            size={14}
            className={"shrink-0 text-muted " + (open ? "rotate-180" : "")}
          />
        </button>
        <button
          aria-label={"Test " + name.toLowerCase()}
          title={action}
          disabled={disabled}
          className={ICON + " enabled:text-ember"}
          onClick={onRun}
        >
          <Run size={16} aria-hidden="true" />
        </button>
      </div>
      {showWarning && !open && (
        <p className="ml-11 pb-1 text-caption text-muted wrap-anywhere">
          {detail}
        </p>
      )}
      {open && (
        <div className="ml-11 mr-3 pb-2 text-caption text-muted wrap-anywhere">
          <p>
            <span className="text-ink">{state}</span> · {detail}
          </p>
          {saved && (
            <p>
              {state !== saved.state
                ? "Last result · " + saved.state + " · "
                : ""}
              {stamp.format(saved.time)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
