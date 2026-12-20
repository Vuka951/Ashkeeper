import { stopGroup } from "../../lib/queries/downloads";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { Download, Trash2, HardDrive } from "lucide-react";
import { ACTION, BUTTON, CHECKBOX } from "../../lib/constants/styles";
import { installStep } from "../../lib/queries/setup";
import { assetKeys, type useAssets } from "../../lib/queries/useAssets";
import { planBatch } from "../../lib/utils/modelBatch";
import type { Inventory } from "../../lib/utils/setup";
import { size } from "../../lib/utils/models";
import Sheet from "../shared/Sheet";
import LibraryFilters, {
  findModels,
  type Entry,
  type Filters,
} from "./LibraryFilters";

type Files = NonNullable<ReturnType<typeof useAssets>["query"]["data"]>;
type Props = {
  inventory: Entry[];
  files: Files;
  initial: Filters;
  close: () => void;
};
const button = BUTTON + " min-h-control px-2 text-ember hover:bg-hover";
const amount = (n: number) => (n === 0 ? "0 MB" : size(n));

export default function ModelBatch({
  inventory,
  files,
  initial,
  close,
}: Props) {
  const client = useQueryClient();
  const [remove, setRemove] = useState(initial.status === "Installed");
  const [filters, setFilters] = useState({ ...initial, status: "" });
  const [ids, setIds] = useState<string[]>([]);
  const [review, setReview] = useState(false);
  const [current, setCurrent] = useState("");
  const [completed, setCompleted] = useState(0);
  const [failure, setFailure] = useState("");
  const [done, setDone] = useState(false);
  const stop = useRef(false);
  const [group] = useState(() => crypto.randomUUID());
  const [stopping, setStopping] = useState(false);
  const [bytes, report] = useState(0);
  const [free, setFree] = useState(files.free);
  const eligible = inventory.filter((item) =>
    remove
      ? item.installed && item.removeId
      : !item.installed && !item.blocked && item.installId,
  );
  const visible = findModels(eligible, filters);
  const picked = eligible.filter((item) => ids.includes(item.id));
  const all =
    visible.length > 0 && visible.every((item) => ids.includes(item.id));
  const plan = planBatch(picked, inventory, files, remove);
  const short = !remove && free !== null && plan.space > free;
  const running = !!current;
  const action = remove ? "Remove" : "Download";
  const [submitted, setSubmitted] = useState(0);
  const count = submitted || picked.length;
  const title = action + " " + count + (count === 1 ? " model" : " models");
  function mode(next: boolean) {
    if (next === remove) return;
    setRemove(next);
    setIds([]);
  }
  async function run() {
    if (!count || running || short) return;
    let active = "Checking disk space";
    setSubmitted(count);
    setCurrent(active);
    try {
      if (!remove) {
        const device = await invoke<Inventory["device"]>("setup_device");
        setFree(device.free);
        if (device.free !== null && device.free < plan.space)
          throw Error(
            "Not enough free space. Select fewer models or free up space.",
          );
        if (plan.python && !device.python && !stop.current) {
          active = "Python 3.12";
          setCurrent(active);
          await installStep(
            {
              id: "python",
              bytes: plan.python,
              name: active,
              installed: false,
            },
            undefined,
            report,
          );
        }
      }
      if (!remove) {
        if (stop.current) return;
        const outcomes = await Promise.allSettled(
          picked.map(async (item, index) => {
            if (!item.installId)
              throw Error("This model is no longer available.");
            const title = item.name + " · " + item.type;
            if (index === 0) setCurrent(title);
            await installStep(
              {
                id: item.installId,
                name: title,
                bytes: item.bytes,
                installed: false,
              },
              item.model,
              (n) => {
                setCurrent(title);
                report(n);
              },
              group,
            );
            setCompleted((n) => n + 1);
            await Promise.all(
              ["models", "canvas", ...assetKeys].map((key) =>
                client.invalidateQueries({ queryKey: [key] }),
              ),
            );
          }),
        );
        const errors = outcomes.flatMap((result, i) =>
          result.status === "rejected" &&
          String(result.reason) !== "Download cancelled."
            ? [picked[i].name + " — " + String(result.reason)]
            : [],
        );
        setFailure(errors.join(" · "));
        return;
      }
      for (const item of picked) {
        if (stop.current) break;
        active = item.name + " · " + item.type;
        setCurrent(active);
        if (!item.removeId) throw Error("This model is no longer available.");
        await invoke("remove_model", { id: item.removeId });
        setCompleted((n) => n + 1);
      }
    } catch (error) {
      setFailure(active + " — " + String(error));
    } finally {
      await Promise.all(
        ["models", "canvas", ...assetKeys].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      setCurrent("");
      setDone(true);
    }
  }
  return (
    <Sheet
      wide
      title={
        done
          ? "Model update"
          : running
            ? "Updating models"
            : review
              ? title + "?"
              : "Select models"
      }
      description={
        done
          ? "The library has been refreshed."
          : running
            ? "Models are processed one at a time."
            : review
              ? remove
                ? "Downloaded models will be deleted. Linked files, chats and saved work stay in place."
                : "Check the files and space estimate before downloading."
              : "Selections stay checked when you change filters."
      }
      close={() => {
        if (!running || !remove) close();
      }}
    >
      {done ? (
        <div className="space-y-4 text-sm">
          <p role="status">
            {completed} of {count} models {remove ? "removed" : "downloaded"}
            {stopping && completed < count ? " · Stopped" : ""}
          </p>
          {failure && (
            <p role="alert" className="text-danger wrap-anywhere">
              {failure}
            </p>
          )}
          <button className={ACTION} onClick={close}>
            Done
          </button>
        </div>
      ) : running ? (
        <div className="space-y-3 text-sm">
          <p role="status">
            {completed} of {count} complete · {current}
            {bytes > 0 ? " · " + size(bytes) : ""}
          </p>
          <progress
            className="w-full accent-ember"
            aria-label="Batch progress"
            max={count}
            value={completed}
          />
          {!remove && (
            <button className={ACTION} onClick={close}>
              Run in background
            </button>
          )}
          <button
            className={button}
            disabled={stopping}
            onClick={() => {
              stop.current = true;
              stopGroup(group);
              setStopping(true);
            }}
          >
            {stopping ? "Stopping…" : "Stop after current item"}
          </button>
        </div>
      ) : (
        <>
          {!review && (
            <>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex gap-2">
                  {[false, true].map((value) => (
                    <button
                      key={String(value)}
                      aria-pressed={remove === value}
                      className={
                        BUTTON +
                        " min-h-control px-3 text-muted aria-pressed:bg-hover aria-pressed:text-ember"
                      }
                      onClick={() => mode(value)}
                    >
                      {value ? <Trash2 size={16} /> : <Download size={16} />}
                      {value ? "Remove" : "Download"}
                    </button>
                  ))}
                </div>
                <button
                  className={button}
                  disabled={!visible.length}
                  onClick={() =>
                    setIds(
                      all
                        ? ids.filter((id) => !visible.some((v) => v.id === id))
                        : [...new Set([...ids, ...visible.map((v) => v.id)])],
                    )
                  }
                >
                  {all ? "Deselect shown" : "Select all shown"}
                </button>
              </div>
              <LibraryFilters
                hideStatus
                value={filters}
                change={setFilters}
                count={
                  filters.type || filters.query || filters.sort
                    ? visible.length
                    : undefined
                }
              />
            </>
          )}
          <div className="mt-2 max-h-[39dvh] [@media(max-height:600px)]:max-h-[26dvh] overflow-y-auto border-y border-line">
            {!review && !visible.length && (
              <p className="py-4 text-sm text-muted">
                No matching models to {action.toLowerCase()}.
              </p>
            )}
            {(review ? picked : visible).map((item) => {
              const linked =
                remove && files.linked.includes(item.removeId ?? "");
              const label = item.name + " · " + item.type;
              return (
                <label
                  key={item.id}
                  className={
                    "flex items-center gap-3 px-2 py-3 text-sm border-b border-line last:border-0 " +
                    (review ? "" : "cursor-pointer hover:bg-hover")
                  }
                >
                  {!review && (
                    <input
                      type="checkbox"
                      className={CHECKBOX + " shrink-0"}
                      aria-label={label}
                      checked={ids.includes(item.id)}
                      onChange={(e) =>
                        setIds(
                          e.target.checked
                            ? [...ids, item.id]
                            : ids.filter((id) => id !== item.id),
                        )
                      }
                    />
                  )}
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {item.name}{" "}
                    <span className="text-caption text-muted">
                      · {item.type}
                    </span>
                  </span>
                  <span className="shrink-0 text-caption text-muted tabular-nums">
                    {linked ? "Unlink only" : amount(item.bytes)}
                  </span>
                </label>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <p className="flex items-center gap-2 font-medium tabular-nums">
                <HardDrive size={17} className="text-lilac" />
                {count} selected ·{" "}
                {remove
                  ? "Free up about " + amount(plan.bytes)
                  : amount(plan.bytes) + " to download"}
              </p>
              {!remove && count > 0 && (
                <p className="mt-1 text-caption text-muted">
                  Allow {size(plan.space)} including setup
                  {free !== null ? " · " + amount(free) + " available" : ""}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              {review ? (
                <button className={button} onClick={() => setReview(false)}>
                  Back
                </button>
              ) : (
                <button
                  className={button}
                  disabled={!count}
                  onClick={() => setIds([])}
                >
                  Clear
                </button>
              )}
              <button
                disabled={!count || short}
                className={ACTION}
                onClick={review ? run : () => setReview(true)}
              >
                {review ? title : "Review"}
              </button>
            </div>
          </div>
          {short && (
            <p role="alert" className="mt-2 text-sm text-danger">
              Not enough free space. Select fewer models or free up space.
            </p>
          )}
          {!!plan.shared && (
            <p className="mt-2 text-caption text-muted">
              Includes {size(plan.shared)} of shared Studio files once.
            </p>
          )}
          {!!plan.python && (
            <p className="mt-2 text-caption text-muted">
              Includes Python · {size(plan.python)}.
            </p>
          )}
          {review && plan.allowance > 0 && (
            <p className="mt-2 text-caption text-muted">
              The estimate includes {size(plan.allowance)} for setup and
              unpacking. Runtime package sizes may vary.
            </p>
          )}
          {review &&
            remove &&
            picked.some((item) => item.installId === "kokoro") && (
              <p className="mt-2 text-caption text-muted">
                Removing Kokoro removes both Emma and Michael.
              </p>
            )}
        </>
      )}
    </Sheet>
  );
}
