import { useRef, useState } from "react";
import { Files } from "lucide-react";
import { ACTION, BUTTON, CHECKBOX } from "../../lib/constants/styles";
import {
  candidates,
  selectedSources,
  type Candidate,
} from "../../lib/utils/sourcePicker";
import type { Attachment } from "../../lib/types/chat";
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
  function open(input: HTMLInputElement) {
    if (!input.files?.length) return;
    warn("");
    choose([]);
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
  async function submit() {
    read(true);
    warn("");
    try {
      const data = await selectedSources(selected);
      if (picker.current) attach(data);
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
      {!!total && (
        <p role="status" className="text-sm">
          {files.length} available · {total - files.length} excluded ·{" "}
          {selected.length} of 4 selected
        </p>
      )}
      <div className="max-h-[34dvh] overflow-y-auto my-2">
        {files.map((item) => (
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
                choose(
                  e.target.checked
                    ? [...selected, item]
                    : selected.filter((f) => f !== item),
                )
              }
            />
            {item.path}
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        className={ACTION}
        disabled={!selected.length || busy}
        onClick={submit}
      >
        {busy ? "Reading…" : "Attach selected files"}
      </button>
    </Sheet>
  );
}
