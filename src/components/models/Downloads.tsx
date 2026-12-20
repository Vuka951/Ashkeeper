import { useEffect, useState } from "react";
import { CircleCheck, CircleX, Download, Pause, Play, X } from "lucide-react";
import {
  clearFinished,
  control,
  pending,
  useDownloads,
  type Job,
} from "../../lib/queries/downloads";
import { BUTTON, ICON } from "../../lib/constants/styles";
import { size } from "../../lib/utils/models";
import Sheet from "../shared/Sheet";

function timing(job: Job) {
  if (job.state !== "Downloading") return job.error || job.state;
  if (job.retryAt)
    return (
      "Connection interrupted · retrying in " +
      Math.max(1, Math.ceil((job.retryAt - Date.now()) / 1000)) +
      " s"
    );
  if (job.total && job.bytes >= job.total) return "Finishing setup…";
  if (!job.speed || Date.now() - job.updated > 5000)
    return job.bytes ? "Estimating…" : "Preparing…";
  const rate =
    job.speed < 1e6
      ? Math.round(job.speed / 1000) + " KB/s"
      : (job.speed / 1e6).toFixed(1) + " MB/s";
  if (!job.total) return rate;
  const seconds = Math.max(1, Math.ceil((job.total - job.bytes) / job.speed));
  return (
    rate +
    " · about " +
    (seconds >= 3600
      ? (seconds / 3600).toFixed(1) + " h"
      : seconds >= 60
        ? Math.ceil(seconds / 60) + " min"
        : seconds + " s") +
    " left"
  );
}
function Transfer({ job }: { job: Job }) {
  const paused = job.state === "Paused";
  const label = (paused ? "Resume " : "Pause ") + job.name;
  return (
    <div className="border-b border-line py-3 last:border-0">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h4 className="wrap-anywhere text-sm font-medium">{job.name}</h4>
          <p className="mt-1 text-caption text-muted tabular-nums wrap-anywhere">
            {timing(job)}
          </p>
        </div>
        {pending(job) ? (
          <>
            <button
              className={ICON}
              title={label}
              aria-label={label}
              disabled={job.changing}
              onClick={() => void control(job, paused ? "resume" : "pause")}
            >
              {paused ? <Play size={17} /> : <Pause size={17} />}
            </button>
            <button
              className={ICON}
              title={"Cancel " + job.name}
              aria-label={"Cancel " + job.name}
              disabled={job.changing}
              onClick={() => void control(job, "cancel")}
            >
              <X size={18} />
            </button>
          </>
        ) : job.state === "Complete" ? (
          <CircleCheck size={18} className="text-success" />
        ) : (
          <CircleX
            size={18}
            className={job.state === "Failed" ? "text-danger" : "text-muted"}
          />
        )}
      </div>
      {pending(job) && (
        <>
          <div className="mt-2 flex items-center gap-3 text-caption text-muted tabular-nums">
            <progress
              className="h-1.5 min-w-0 flex-1 accent-ember"
              aria-label={job.name}
              max={job.total || 1}
              value={job.total ? job.bytes : undefined}
            />
            <span>
              {size(job.bytes)}
              {job.total > 0 &&
                " / " +
                  size(job.total) +
                  " · " +
                  Math.min(100, Math.floor((job.bytes * 100) / job.total)) +
                  "%"}
            </span>
          </div>
          {job.error && (
            <p role="alert" className="text-caption text-danger">
              {job.error}
            </p>
          )}
        </>
      )}
    </div>
  );
}
export default function Downloads({ always = false }: { always?: boolean }) {
  const jobs = useDownloads();
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => tick((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, [open]);
  const active = jobs.filter(pending);
  const finished = jobs.filter((j) => !pending(j)).reverse();
  if (!always && !open && !active.length) return null;
  return (
    <>
      <button
        className={BUTTON + " min-h-control px-2 text-ember hover:bg-hover"}
        title="Downloads"
        aria-label="Downloads"
        onClick={() => setOpen(true)}
      >
        <Download size={17} />
        {active.length || null}
      </button>
      {open && (
        <Sheet
          title="Downloads"
          description="Unfinished downloads resume when you reopen Ashkeeper. Paused downloads wait for you."
          close={() => setOpen(false)}
        >
          {!jobs.length && (
            <p className="text-sm text-muted">No downloads this session.</p>
          )}
          {active.map((job) => (
            <Transfer key={job.key} job={job} />
          ))}
          {!!finished.length && (
            <>
              <div className="flex items-center justify-between border-b border-line text-caption text-muted">
                <span>This session</span>
                <button
                  className={BUTTON + " min-h-control text-ember"}
                  onClick={clearFinished}
                >
                  Clear finished
                </button>
              </div>
              {finished.map((job) => (
                <Transfer key={job.key} job={job} />
              ))}
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
