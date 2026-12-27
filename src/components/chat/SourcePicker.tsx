import { useRef, useState, useMemo } from "react";
import { Files } from "lucide-react";
import {
  ACTION,
  BUTTON,
  CHECKBOX,
  LABELED_FIELD,
} from "../../lib/constants/styles";
import {
  matchSources,
  candidates,
  selectedSources,
  type Candidate,
} from "../../lib/utils/sourcePicker";
import type { Attachment } from "../../lib/types/chat";
import { privateLocations } from "../../lib/utils/sourcePrivacy";
import Sheet from "../shared/Sheet";

export default function SourcePicker({
  attach,
}: {
  attach: (file: Attachment) => void;
}) {
  const [active, show] = useState(false);
  return (
    <>
      <button
        className={BUTTON + " min-h-control px-2 hover:bg-hover"}
        type="button"
        onClick={() => show(true)}
      >
        <Files size={17} className="text-ember" />
        Source files
      </button>
      {active && <Picker attach={attach} close={() => show(false)} />}
    </>
  );
}
function Picker({
  attach,
  close,
}: {
  attach: (file: Attachment) => void;
  close: () => void;
}) {
  const folder = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [files, list] = useState<Candidate[]>([]);
  const [total, count] = useState(0);
  const [selected, choose] = useState<Candidate[]>([]);
  const [error, warn] = useState("");
  const [busy, read] = useState(false);
  const [query, filter] = useState("");
  const [limit, more] = useState(40);
  const hits = useMemo(() => matchSources(files, query), [files, query]);
  function open(input: HTMLInputElement) {
    if (!input.files?.length) return;
    warn("");
    select([]);
    filter("");
    more(40);
    list([]);
    count(input.files.length);
    try {
      list(candidates(input.files));
    } catch (e) {
      warn(String(e));
    } finally {
      input.value = "";
    }
  }
  const [related, suggest] = useState<Candidate[]>();
  const [flagged, review] = useState<{ data: Attachment; hints: string[] }>();
  function select(items: Candidate[]) {
    review(undefined);
    choose(items);
    suggest(undefined);
    warn("");
  }
  async function submit(inspect = false) {
    read(true);
    warn("");
    try {
      const data = await selectedSources(selected);
      if (!picker.current) return;
      if (inspect) {
        const { nearbySources } = await import("../../lib/utils/sourceLinks");
        suggest(nearbySources(data, files));
      } else {
        const hints = privateLocations(data);
        if (hints.length) review({ data, hints });
        else attach(data);
      }
    } catch (e) {
      warn(String(e));
    } finally {
      read(false);
    }
  }
  return (
    <Sheet
      title="Choose source files"
      description="Only selected files are read. Check for private details before attaching. This leaves your originals untouched."
      close={close}
    >
      <input
        type="file"
        aria-label="Select source files"
        multiple
        hidden
        ref={picker}
        onChange={(e) => open(e.currentTarget)}
      />
      <input
        type="file"
        multiple
        hidden
        aria-label="Select source folder"
        ref={folder}
        onChange={(e) => open(e.currentTarget)}
      />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={BUTTON + " min-h-control text-ember"}
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          Choose files
        </button>
        {"webkitdirectory" in HTMLInputElement.prototype && (
          <button
            type="button"
            className={BUTTON + " min-h-control text-ember"}
            disabled={busy}
            onClick={() => {
              if (folder.current) {
                folder.current.webkitdirectory = true;
                folder.current.click();
              }
            }}
          >
            Choose folder
          </button>
        )}
      </div>
      <p className="text-sm text-muted">
        UTF-8 source files up to 240 KB each. Hidden, generated and some
        sensitive filenames are excluded. Folders share relative paths with your
        draft.
      </p>
      {!!files.length && (
        <label className="block my-2 text-sm">
          Filter source paths
          <input
            type="search"
            className={LABELED_FIELD}
            value={query}
            maxLength={200}
            onChange={(e) => {
              filter(e.target.value);
              more(40);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
          />
        </label>
      )}
      {!!total && (
        <p role="status" className="text-sm">
          {hits.length} matching · {total - files.length} excluded ·{" "}
          {selected.length} of 4 selected
        </p>
      )}
      <div className="max-h-[34dvh] overflow-y-auto my-2">
        {hits.slice(0, limit).map((item) => (
          <label
            key={item.path}
            className="min-h-control flex items-center gap-2 text-sm wrap-anywhere"
          >
            <input
              type="checkbox"
              className={CHECKBOX}
              disabled={
                busy || (!selected.includes(item) && selected.length === 4)
              }
              checked={selected.includes(item)}
              onChange={(e) =>
                select(
                  e.target.checked
                    ? [...selected, item]
                    : selected.filter((f) => f !== item),
                )
              }
            />
            {item.path}
          </label>
        ))}
        {hits.length > limit && (
          <button
            type="button"
            className={BUTTON + " min-h-control text-ember"}
            onClick={() => more(limit + 40)}
          >
            Show more files
          </button>
        )}
      </div>
      {selected.some((f) => !hits.slice(0, limit).includes(f)) && (
        <p className="text-sm break-all">
          Also selected:{" "}
          {selected
            .filter((f) => !hits.slice(0, limit).includes(f))
            .map((f) => f.path)
            .join(", ")}
        </p>
      )}
      {related && (
        <div className="text-sm break-all">
          <p role="status">
            {related.length
              ? "Possible direct imports"
              : "No new relative imports found in the first 32,000 characters of selected JavaScript or TypeScript."}
          </p>
          {related.map((item) => (
            <button
              type="button"
              className={BUTTON + " min-h-control text-ember"}
              key={item.path}
              disabled={busy || selected.length >= 4}
              onClick={() => select([...selected, item])}
            >
              Add {item.path}
            </button>
          ))}
        </div>
      )}
      {selected.some((f) => /\.[cm]?[jt]sx?$/i.test(f.path)) &&
        selected.length < 4 && (
          <button
            type="button"
            className={BUTTON + " min-h-control text-ember mr-3"}
            disabled={busy}
            onClick={() => submit(true)}
          >
            Find related files
          </button>
        )}
      {flagged && (
        <div role="alert" className="text-sm break-all">
          <p>
            Possible private values. Check the original files first. Excerpts
            and filenames may appear in saved chats and exports.
          </p>
          <ul>
            {flagged.hints.map((hit) => (
              <li key={hit}>{hit}</li>
            ))}
          </ul>
          <button
            type="button"
            className={BUTTON + " min-h-control text-ember"}
            disabled={busy}
            onClick={() => select([])}
          >
            Clear selection
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        className={ACTION}
        disabled={!selected.length || busy}
        onClick={() => (flagged ? attach(flagged.data) : submit())}
      >
        {busy
          ? "Reading…"
          : flagged
            ? "Attach anyway"
            : "Attach selected files"}
      </button>
    </Sheet>
  );
}
