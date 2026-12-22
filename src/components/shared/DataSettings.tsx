import {
  FileImage,
  History,
  Plus,
  RotateCcw,
  AudioLines,
  CopyCheck,
  HardDrive,
  Folder,
  Archive,
  ShieldCheck,
  Clock,
} from "lucide-react";
import { flushWork } from "../../lib/queries/work";
import { flushDrafts } from "../../lib/queries/privateDrafts";
import { Protection } from "./Vault";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { ACTION, BUTTON, LABELED_FIELD, ROW } from "../../lib/constants/styles";
import Sheet from "./Sheet";
import { useDownloads, pending } from "../../lib/queries/downloads";
type BackupHistory = {
  token: string;
  name: string;
  versions: { id: number; time: number; added: number; total: number }[];
};
type SharingResult = { changed: number; freed: number; compacted: boolean };
type Info = {
  sharing?: { count: number; bytes: number; saved: number; enabled: boolean };
  database: number;
  trash: number;
  keep: number;
  protected: boolean;
  free?: number;
  deleted?: { id: string; title: string; expires: number }[];
  backups?: { name: string; time: number; size: number }[];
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
  const [history, setHistory] = useState<BackupHistory>();
  const [verified, setVerified] = useState<number>();
  const [result, setResult] = useState<SharingResult>();
  const [catalog, browse] = useState<{
    token: string;
    projects: string[];
    media?: {
      kind: "image" | "audio";
      id: number;
      bytes: number;
      title: string;
    }[];
    chats: { id: string; title: string }[];
  }>();
  const [audit, inspected] = useState<{
    unused: number;
    projects: { name: string; bytes: number }[];
  }>();
  const [review, report] = useState<
    {
      source: string;
      count: number;
      duplicates: number;
      bytes: number;
      detached: number;
    }[]
  >();
  const [semantic, toggleSemantic] = useState(
    () => localStorage.getItem("project.semantic") === "yes",
  );
  const [eraseId, requestErase] = useState<string>();
  const [restoreName, requestRestore] = useState<string>();
  const [projectName, rename] = useState("");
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
  async function backup(restoreFile: boolean, automatic?: string) {
    await flushWork();
    await flushDrafts();
    const file = await invoke<string | null>("backup_data", {
      pass,
      restoreFile,
      automatic,
    });
    ask(false);
    requestRestore(undefined);
    if (!file) return;
    change("");
    if (restoreFile) finishRestore(file);
    else show("Saved " + file);
  }
  function finishRestore(file: string) {
    localStorage.removeItem("project");
    for (const k of Object.keys(localStorage))
      if (k.startsWith("ashkeeper.draft.")) localStorage.removeItem(k);
    localStorage.setItem("restore.notice", file);
    location.reload();
  }
  async function snapshot(
    action: "create" | "open" | "append" | "restore" | "verify",
    version?: number,
  ) {
    setVerified(undefined);
    if (action !== "open" && action !== "verify") {
      await flushWork();
      await flushDrafts();
    }
    const result = await invoke<
      BackupHistory | { recovery: string } | { verified: number } | null
    >("incremental_backup", {
      action,
      version,
      pass,
      token: history?.token,
    });
    if (!result) return;
    if ("verified" in result) {
      setVerified(result.verified);
      return;
    }
    if ("recovery" in result) {
      finishRestore(result.recovery);
      return;
    }
    setHistory(result);
    if (action !== "open") show("Snapshot saved");
  }
  async function share(action: "share" | "unpack" | "compact") {
    setResult(undefined);
    await flushWork();
    await flushDrafts();
    const updated = await invoke<SharingResult>("share_media", { action });
    report(undefined);
    setResult(updated);
    show(
      action === "unpack"
        ? "Media unpacked"
        : updated.compacted
          ? bytes(updated.freed) + " freed on disk"
          : "Space is available for reuse inside the database.",
    );
  }
  const potential = review?.reduce((sum, r) => sum + r.bytes, 0) ?? 0;
  const data = info.data;
  const largest = Math.max(1, ...Object.values(data?.sizes ?? {}));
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
            <h3 className="flex items-center gap-2 font-semibold">
              <Archive className="text-ember" size={18} />
              Back up saved work
            </h3>
            <details className="text-caption text-muted">
              <summary className="cursor-pointer">What’s included?</summary>
              Chats, projects, memories, Cinders, indexed documents and media.
              Save original documents, models, drafts and device preferences
              separately.
            </details>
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
                title={
                  pass
                    ? "Save an encrypted backup"
                    : "Save an unencrypted backup"
                }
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
            <details className="space-y-2">
              <summary className="cursor-pointer text-ember">
                Incremental backups
              </summary>
              <p className="text-caption text-muted">
                Keep snapshots in one file. Unchanged media is stored once. Use
                the passphrase above for encryption.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  className={history ? BUTTON : ACTION}
                  title={
                    pass
                      ? "Save the first snapshot in a new encrypted history"
                      : "Save the first snapshot in a new unencrypted history"
                  }
                  onClick={() => run(() => snapshot("create"))}
                >
                  <History size={16} /> Create history
                </button>
                <button
                  className={BUTTON}
                  title="Choose a trusted .ashhistory file"
                  onClick={() => run(() => snapshot("open"))}
                >
                  <Folder size={16} /> Open history
                </button>
              </div>
              {history && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 truncate" title={history.name}>
                      {history.name.split(/[\\/]/).pop()}
                    </span>
                    <button
                      className={ACTION}
                      title={"Save changes to " + history.name}
                      onClick={() => run(() => snapshot("append"))}
                    >
                      <Plus size={16} /> Add snapshot
                    </button>
                  </div>
                  <div className="max-h-48 divide-y divide-hover overflow-y-auto">
                    {history.versions.map((v) => (
                      <div
                        key={v.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2"
                      >
                        <div className="text-caption">
                          #{v.id} · {new Date(v.time * 1000).toLocaleString()}
                          <p
                            className="text-muted"
                            title="New data excludes the history index and file overhead"
                          >
                            {bytes(v.added)} new · {bytes(v.total - v.added)}{" "}
                            reused
                          </p>
                        </div>
                        <button
                          className={BUTTON}
                          aria-label={"Verify snapshot " + v.id}
                          title="Rebuild and check this snapshot in a temporary file. Your library stays unchanged."
                          onClick={() => run(() => snapshot("verify", v.id))}
                        >
                          <ShieldCheck size={16} />{" "}
                          {verified === v.id ? (
                            <span role="status">Verified</span>
                          ) : (
                            "Verify"
                          )}
                        </button>
                        <button
                          className={BUTTON}
                          disabled={downloading}
                          aria-label={"Restore snapshot " + v.id}
                          title="Review before replacing saved work and clearing drafts. A recovery copy will be saved."
                          onClick={() => run(() => snapshot("restore", v.id))}
                        >
                          <RotateCcw size={16} /> Restore
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </details>
            <details className="space-y-2">
              <summary className="cursor-pointer text-ember">
                Browse backup and recover a chat or media
              </summary>
              <p>
                Open a trusted backup. Chats go to General chats. Images and
                recordings go to favourites without project links.
              </p>
              <button
                className={BUTTON}
                onClick={() =>
                  run(async () => {
                    browse(undefined);
                    browse(
                      (await invoke<typeof catalog>("browse_backup", {
                        pass,
                      })) ?? undefined,
                    );
                  })
                }
              >
                Browse backup
              </button>
              {catalog && (
                <>
                  <p>
                    {catalog.projects.length} projects ·{" "}
                    {catalog.projects.join(", ")}
                  </p>
                  {(["image", "audio"] as const).map((kind) => {
                    const list = catalog.media?.filter((m) => m.kind === kind);
                    if (!list?.length) return null;
                    const image = kind === "image";
                    const destination = image ? "Canvas" : "Studio";
                    const Icon = image ? FileImage : AudioLines;
                    return (
                      <details key={kind}>
                        <summary className="cursor-pointer text-ember">
                          {destination} · {list.length}
                        </summary>
                        <div className="max-h-64 overflow-auto">
                          {list.map((m) => (
                            <button
                              className={ROW}
                              key={m.id}
                              title={
                                "Recover in " +
                                destination +
                                " favourites · " +
                                m.title
                              }
                              onClick={() =>
                                run(async () => {
                                  const copied = await invoke<boolean>(
                                    "recover_media",
                                    {
                                      kind,
                                      token: catalog.token,
                                      id: m.id,
                                      pass,
                                    },
                                  );
                                  await Promise.all(
                                    [
                                      "history-settings",
                                      image
                                        ? "canvas-history"
                                        : "studio-history",
                                    ].map((k) =>
                                      client.invalidateQueries({
                                        queryKey: [k],
                                      }),
                                    ),
                                  );
                                  show(
                                    (copied ? "Recovered in " : "Already in ") +
                                      destination +
                                      " favourites",
                                  );
                                  report(undefined);
                                  inspected(undefined);
                                  browse(undefined);
                                  change("");
                                })
                              }
                            >
                              <Icon size={16} className="shrink-0 text-ember" />
                              <span className="truncate">
                                Recover · {m.title || destination + " " + m.id}
                              </span>
                              <span className="ml-auto shrink-0 text-caption text-muted">
                                {bytes(m.bytes)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </details>
                    );
                  })}
                  <div className="max-h-64 overflow-auto">
                    {catalog.chats.map((c) => (
                      <button
                        className={ROW}
                        key={c.id}
                        onClick={() =>
                          run(async () => {
                            await flushWork();
                            const title = await invoke<string>("recover_chat", {
                              pass,
                              id: c.id,
                              token: catalog.token,
                            });
                            await client.invalidateQueries({
                              queryKey: ["history"],
                            });
                            show(title + " · General chats");
                            browse(undefined);
                            change("");
                          })
                        }
                      >
                        Copy · {c.title}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </details>
            <details className="space-y-2">
              <summary className="cursor-pointer text-ember">
                Project recall and storage checks
              </summary>
              <button
                className={ROW}
                aria-pressed={semantic}
                onClick={() => {
                  localStorage.setItem(
                    "project.semantic",
                    semantic ? "no" : "yes",
                  );
                  toggleSemantic(!semantic);
                }}
              >
                Search by meaning in project recall · {semantic ? "On" : "Off"}
              </button>
              <p>
                Uses the Library embedding model for project questions with
                memory on. The first search can take longer. If unavailable,
                search uses text matches.
              </p>
              <button
                className={BUTTON}
                onClick={() =>
                  run(async () => {
                    await flushWork();
                    inspected(
                      await invoke("inspect_storage", { clean: false }),
                    );
                  })
                }
              >
                Check database and Paint layers
              </button>
              <button
                className={ROW}
                title="Compare local files by content. This scan does not delete anything."
                onClick={() =>
                  run(async () => {
                    report(await invoke("review_media"));
                  })
                }
              >
                <CopyCheck size={16} />
                Check duplicate and detached media
              </button>
              {data.sharing?.enabled && (
                <div className="space-y-2">
                  <p className="text-caption text-muted">
                    {data.sharing.count} shared records ·{" "}
                    {bytes(data.sharing.saved)} saved
                  </p>
                  <button
                    className={BUTTON}
                    title="Put a full copy in each record. This uses more disk space and restores compatibility with earlier versions."
                    onClick={() => run(() => share("unpack"))}
                  >
                    <RotateCcw size={16} /> Unpack media
                  </button>
                </div>
              )}
              {result && !result.compacted && (
                <div className="space-y-2">
                  <p className="text-caption text-muted">
                    Space is reusable inside Ashkeeper. Close other tasks or
                    free up disk space to shrink the database.
                  </p>
                  <button
                    className={BUTTON}
                    title="Try shrinking the database file again without changing your records"
                    onClick={() => run(() => share("compact"))}
                  >
                    Retry compaction
                  </button>
                </div>
              )}
              {review && (
                <div className="space-y-2">
                  <p className="text-caption text-muted">
                    Detached items have a missing chat or project. This scan
                    leaves all records unchanged.
                  </p>
                  {potential > 0 && (
                    <>
                      <button
                        className={ACTION}
                        title="Store identical media once on this device. Each record can still be opened and deleted independently."
                        onClick={() => run(() => share("share"))}
                      >
                        <CopyCheck size={16} /> Share duplicate media
                      </button>
                      <p className="text-caption text-muted">
                        Save up to {bytes(potential)} locally. All records stay
                        separate. Unpack before using an older Ashkeeper
                        version.
                      </p>
                    </>
                  )}
                  {review.map((row) => (
                    <div
                      key={row.source}
                      className="rounded-lg border border-edge p-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>
                          {row.source} · {row.count}
                        </span>
                        <span className="text-ember">{bytes(row.bytes)}</span>
                      </div>
                      <div className="mt-1 h-1 overflow-hidden rounded-full bg-hover">
                        <div
                          className="h-full bg-ember"
                          style={{
                            width:
                              (100 * row.duplicates) / Math.max(1, row.count) +
                              "%",
                          }}
                        />
                      </div>
                      <p className="text-caption text-muted">
                        {row.duplicates} extra · {row.detached} detached
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {audit && (
                <>
                  <p>
                    Database check passed. Unused Paint layers ·{" "}
                    {bytes(audit.unused)}
                  </p>
                  {audit.unused > 0 && (
                    <button
                      className={BUTTON}
                      onClick={() =>
                        run(async () => {
                          await flushWork();
                          const cleaned = await invoke<{ unused: number }>(
                            "inspect_storage",
                            { clean: true },
                          );
                          show(
                            "Freed " +
                              bytes(cleaned.unused) +
                              " for reuse in the database.",
                          );
                          inspected(undefined);
                        })
                      }
                    >
                      Remove unreferenced layers
                    </button>
                  )}
                  <p>Generated image and audio history by project</p>
                  {audit.projects.map((p, i) => (
                    <p key={i}>
                      {p.name} · {bytes(p.bytes)}
                    </p>
                  ))}
                </>
              )}
            </details>
            <details className="space-y-2">
              <summary className="cursor-pointer text-ember">
                Recover one project
              </summary>
              <p>
                Copy a named project and its linked documents, chats and media
                from a trusted backup. It gets a new name. Existing projects
                stay in place. Enter the backup passphrase above if needed.
              </p>
              <label className="block">
                Project name in backup
                <input
                  className={LABELED_FIELD}
                  value={projectName}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
              <button
                className={ACTION}
                disabled={!projectName.trim() || downloading}
                onClick={() =>
                  run(async () => {
                    await flushWork();
                    const restored = await invoke<string | null>(
                      "recover_project",
                      { name: projectName.trim(), pass },
                    );
                    if (!restored) return;
                    change("");
                    rename("");
                    show("Recovered " + restored);
                    await Promise.all(
                      [
                        "projects",
                        "books",
                        "history",
                        "studio-history",
                        "workspace-images",
                        "canvas-history",
                      ].map((key) =>
                        client.invalidateQueries({ queryKey: [key] }),
                      ),
                    );
                  })
                }
              >
                Choose backup and copy project
              </button>
            </details>
            {confirm && (
              <div className="space-y-2 rounded-lg border border-edge p-3">
                <p>
                  Restore replaces saved work and clears unsent drafts. A{" "}
                  {data.protected ? "password-protected" : "plain"} copy of
                  current saved work stays in your app folder. Ashkeeper will
                  reload. Only open backups you trust.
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
                    trash: Number(f.get("trash")),
                    keep: Number(f.get("keep")),
                  });
                  show("Storage policy saved.");
                });
              }}
            >
              <h3 className="flex items-center gap-2 font-semibold">
                <Clock size={18} className="text-ember" />
                Retention
              </h3>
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
              <label className="block">
                Automatic backups to keep
                <select
                  className={LABELED_FIELD}
                  name="keep"
                  defaultValue={data.keep ?? 0}
                >
                  {[0, 3, 7, 14, 30].map((n) => (
                    <option key={n} value={n}>
                      {n || "All"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                Keep newly deleted chats in trash
                <select
                  name="trash"
                  className={LABELED_FIELD}
                  defaultValue={data.trash ?? 30}
                >
                  {[1, 7, 30, 90].map((n) => (
                    <option key={n} value={n}>
                      {n} days
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-muted">
                At startup, expired chats go to trash unless pinned or archived.
                Automatic backups are{" "}
                {data.protected
                  ? "encrypted with your app password"
                  : "unencrypted"}
                . Older copies above your limit are removed after the next
                successful backup.
              </p>
              <button className={ACTION}>Save storage policy</button>
            </form>
          </section>
          <section className="min-w-0 space-y-3">
            <h3 className="flex items-center gap-2 font-semibold">
              <ShieldCheck size={18} className="text-ember" />
              Privacy and recovery
            </h3>
            <Protection enabled={!!data.protected} run={run} />
            <details>
              <summary className="cursor-pointer text-ember">
                Trash · {data.deleted?.length ?? 0}
              </summary>
              {data.deleted?.map((c) => (
                <div key={c.id} className="border-b border-line py-2">
                  <p className="wrap-anywhere">{c.title}</p>
                  <p className="text-caption text-muted">
                    Expires {new Date(c.expires * 1000).toLocaleString()}
                  </p>
                  <div className="flex flex-wrap gap-4">
                    {[false, true].map((erase) => (
                      <button
                        key={String(erase)}
                        className={BUTTON}
                        onClick={() => {
                          if (erase && c.id !== eraseId) {
                            requestErase(c.id);
                            return;
                          }
                          requestErase(undefined);
                          run(async () => {
                            await invoke("trash_action", { id: c.id, erase });
                            await client.invalidateQueries({
                              queryKey: ["history"],
                            });
                            show(
                              erase
                                ? "Permanently deleted."
                                : "Conversation restored.",
                            );
                          });
                        }}
                      >
                        {erase ? (
                          eraseId === c.id ? (
                            <span className="text-danger">
                              Confirm permanent deletion
                            </span>
                          ) : (
                            "Delete forever"
                          )
                        ) : (
                          "Restore chat"
                        )}
                      </button>
                    ))}
                    {eraseId === c.id && (
                      <button
                        className={BUTTON}
                        onClick={() => requestErase(undefined)}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </details>
            <details>
              <summary className="cursor-pointer text-ember">
                Automatic backup history · {data.backups?.length ?? 0}
              </summary>
              {data.backups?.map((b) => (
                <div key={b.name} className="py-2">
                  <p>{b.name}</p>
                  {new Date(b.time * 1000).toLocaleString()} · {bytes(b.size)}{" "}
                  <button
                    disabled={downloading}
                    className={BUTTON + " text-ember"}
                    onClick={() =>
                      requestRestore(
                        restoreName === b.name ? undefined : b.name,
                      )
                    }
                    aria-expanded={restoreName === b.name}
                  >
                    Review and restore
                  </button>
                  {restoreName === b.name && (
                    <div className="space-y-2 rounded-lg border border-edge p-3">
                      <p>
                        Restore replaces saved work, clears unsent drafts and
                        reloads Ashkeeper. A{" "}
                        {data.protected ? "password-protected" : "plain"}{" "}
                        recovery copy stays in the app folder. Enter the backup
                        passphrase above if needed.
                      </p>
                      <button
                        className={ACTION}
                        disabled={downloading}
                        onClick={() => run(() => backup(true, b.name))}
                      >
                        Replace saved work
                      </button>
                      <button
                        className={BUTTON + " ml-2"}
                        onClick={() => requestRestore(undefined)}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </details>
            <h3 className="flex items-center gap-2 border-t border-line pt-3 font-semibold">
              <HardDrive size={18} className="text-ember" />
              Database · {bytes(data.database)}
            </h3>
            {data.free != null && <p>{bytes(data.free)} available</p>}
            <p className="break-all text-caption text-muted">{data.root}</p>
            <dl>
              {Object.entries(data.sizes)
                .sort((a, b) => b[1] - a[1])
                .map(([k, n]) => (
                  <div
                    key={k}
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-1 py-1"
                    title={k + " · " + bytes(n)}
                  >
                    <dt>{k}</dt>
                    <dd className="text-muted tabular-nums">{bytes(n)}</dd>
                    <dd
                      aria-hidden="true"
                      className="col-span-2 h-1.5 rounded-full bg-edge"
                    >
                      <div
                        className="h-full rounded-full bg-lilac"
                        style={{ width: (100 * n) / largest + "%" }}
                      />
                    </dd>
                  </div>
                ))}
            </dl>
            <p className="text-caption text-muted">
              Approximate sizes relative to the largest category. Chat models
              include external files.
            </p>
            <h3 className="flex items-center gap-2 font-semibold">
              <Folder size={18} className="text-ember" />
              New chat model downloads
            </h3>
            <p className="break-all text-muted">{data.folder}</p>
            <p>
              Existing files stay in place. Keep external drives connected. Use
              an empty Ashkeeper-GGUF subfolder for managed files.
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
