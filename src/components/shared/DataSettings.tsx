import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import Sheet from "./Sheet";
import { useDownloads, pending } from "../../lib/queries/downloads";
type Info = {
  database: number;
  sizes: Record<string, number>;
  root: string;
  folder: string;
  days: number;
  interval: number;
};
function bytes(n: number) {
  return n > 1e9
    ? (n / 1e9).toFixed(2) + " GB"
    : n > 1e6
      ? (n / 1e6).toFixed(1) + " MB"
      : Math.ceil(n / 1000) + " KB";
}
export default function DataSettings({ close }: { close: () => void }) {
  const client = useQueryClient();
  const info = useQuery({
    queryKey: ["storage"],
    queryFn: () => invoke<Info>("storage_info"),
    staleTime: 0,
  });
  const [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [status, show] = useState(""),
    [pass, change] = useState(""),
    [confirm, ask] = useState(false);
  const downloading = useDownloads().some(pending);
  async function run(task: () => Promise<void>) {
    wait(true);
    fail("");
    show("");
    try {
      await task();
      await info.refetch();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  async function backup(restoreFile: boolean) {
    const file = await invoke<string | null>("backup_data", {
      pass,
      restoreFile,
    });
    ask(false);
    if (!file) return;
    change("");
    if (restoreFile) {
      localStorage.removeItem("project");
      for (const k of Object.keys(localStorage))
        if (k.startsWith("ashkeeper.draft.")) localStorage.removeItem(k);
      localStorage.setItem("restore.notice", file);
      location.reload();
    } else show("Saved " + file);
  }
  const data = info.data;
  return (
    <Sheet
      title="Data and storage"
      wide
      description="Manage saved work on this device."
      close={() => {
        if (!busy) close();
      }}
    >
      {(error || info.error) && (
        <p role="alert" className="mb-3 text-danger">
          {error || String(info.error)}
        </p>
      )}
      {(busy || status) && (
        <p role="status" className="mb-3 break-all text-ember">
          {busy ? "Working…" : status}
        </p>
      )}
      {data && (
        <fieldset
          disabled={busy}
          className="grid min-w-0 gap-6 text-sm md:grid-cols-2"
        >
          <section className="min-w-0 space-y-3">
            <h3 className="font-semibold">Back up saved work</h3>
            <p className="text-muted">
              Includes chats, projects, memories, Cinders, indexed documents and
              media. Excludes model files, original documents, drafts and device
              preferences.
            </p>
            <label className="block">
              Backup passphrase
              <input
                type="password"
                autoComplete="off"
                className={LABELED_FIELD}
                value={pass}
                onChange={(e) => change(e.target.value)}
                placeholder="Leave blank for unencrypted files"
              />
            </label>
            <div className="flex flex-wrap gap-3">
              <button
                className={ACTION}
                onClick={() => run(() => backup(false))}
              >
                Save backup
              </button>
              <button
                className={BUTTON}
                disabled={downloading}
                onClick={() => ask(!confirm)}
              >
                Restore backup
              </button>
            </div>
            {confirm && (
              <div className="space-y-2 rounded-lg border border-edge p-3">
                <p>
                  Restore replaces saved work and clears unsent drafts. An
                  unencrypted copy of current saved work stays in your app
                  folder. Ashkeeper will reload. Only open backups you trust.
                </p>
                <button
                  className={ACTION}
                  onClick={() => run(() => backup(true))}
                >
                  Choose backup and restore
                </button>
              </div>
            )}
            <form
              className="space-y-3 border-t border-line pt-3"
              key={data.interval + "-" + data.days}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(async () => {
                  await invoke("storage_policy", {
                    days: Number(f.get("days")),
                    interval: Number(f.get("interval")),
                  });
                  show("Storage policy saved.");
                });
              }}
            >
              <label className="block">
                Automatic backups
                <select
                  name="interval"
                  className={LABELED_FIELD}
                  defaultValue={data.interval}
                >
                  {[0, 1, 7, 30].map((n) => (
                    <option key={n} value={n}>
                      {n ? "Every " + n + (n === 1 ? " day" : " days") : "Off"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                Keep recent chats
                <select
                  name="days"
                  className={LABELED_FIELD}
                  defaultValue={data.days}
                >
                  {[0, 30, 90, 365].map((n) => (
                    <option key={n} value={n}>
                      {n ? n + " days" : "Forever"}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-muted">
                At startup, due backups go to the backups folder unencrypted.
                Older unpinned, unarchived chats are permanently removed if you
                chose a time limit.
              </p>
              <button className={ACTION}>Save storage policy</button>
            </form>
          </section>
          <section className="min-w-0 space-y-3">
            <h3 className="font-semibold">Database · {bytes(data.database)}</h3>
            <p className="break-all text-caption text-muted">{data.root}</p>
            <dl>
              {Object.entries(data.sizes).map(([k, n]) => (
                <div
                  key={k}
                  className="flex justify-between border-b border-line py-2"
                >
                  <dt>{k}</dt>
                  <dd>{bytes(n)}</dd>
                </div>
              ))}
            </dl>
            <p className="text-caption text-muted">
              Approximate content sizes. Chat models include linked files
              outside the database.
            </p>
            <h3 className="font-semibold">New chat model downloads</h3>
            <p className="break-all text-muted">{data.folder}</p>
            <p>
              Choose a folder or external drive. Existing files stay in place.
              Keep the drive connected for access. Use an empty Ashkeeper-GGUF
              subfolder for managed files.
            </p>
            <div className="flex gap-3">
              {[false, true].map((reset) => (
                <button
                  key={String(reset)}
                  className={reset ? BUTTON : ACTION}
                  disabled={downloading}
                  onClick={() =>
                    run(async () => {
                      await invoke("choose_folder", { reset });
                      await client.invalidateQueries();
                    })
                  }
                >
                  {reset ? "Use default" : "Choose folder"}
                </button>
              ))}
            </div>
            {downloading && (
              <p>
                Finish or cancel queued downloads before restoring or changing
                folders.
              </p>
            )}
          </section>
        </fieldset>
      )}
    </Sheet>
  );
}
