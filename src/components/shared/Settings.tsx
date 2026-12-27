import { useState, useRef, useEffect } from "react";
import { CHECKBOX } from "../../lib/constants/styles";
import { exportFile } from "../../lib/utils/export";
import { useMutation } from "@tanstack/react-query";
import { version } from "../../../package.json";
import { invoke, Channel } from "@tauri-apps/api/core";
import { useQuery } from "@tanstack/react-query";
import {
  WandSparkles,
  ListChecks,
  Settings2,
  CloudOff,
  Database,
  Gauge,
  SlidersHorizontal,
  AudioLines,
  Bookmark,
  Boxes,
  Flame,
  BookOpen,
  Activity,
  Palette,
  ChevronDown,
  Download,
  FileJson,
} from "lucide-react";
import Load from "./Load";
import Sheet from "./Sheet";
import { ROW } from "../../lib/constants/styles";
import type { Panel } from "../../lib/types/chat";
export default function Settings({
  open,
  close,
  news,
}: {
  news?: boolean;
  open: (p: Panel) => void;
  close: () => void;
}) {
  const [more, setMore] = useState(
    localStorage.getItem("creation.mode") === "Manual",
  );
  const [monitor, showMonitor] = useState(false);
  const [about, showAbout] = useState(false);
  const report = useMutation({
    mutationFn: async () =>
      exportFile(
        "json",
        JSON.stringify(
          {
            version,
            device: device.data,
            resources: await invoke("resources"),
          },
          null,
          2,
        ),
      ),
  });
  const release = useQuery({
    enabled: false,
    queryKey: ["latest-release"],
    queryFn: () =>
      invoke<{ version: string; signed: boolean }>("latest_release"),
  });
  const [progress, track] = useState<[number, number | null]>();
  const pending = useRef(false);
  useEffect(
    () => () => {
      if (pending.current) void invoke("cancel_update").catch(() => {});
    },
    [],
  );
  const download = useMutation({
    mutationFn: async (release: string) => {
      pending.current = true;
      track(undefined);
      const channel = new Channel<[number, number | null]>();
      channel.onmessage = track;
      try {
        return await invoke<boolean>("download_update", {
          release,
          progress: channel,
        });
      } finally {
        pending.current = false;
        channel.onmessage = () => {};
      }
    },
  });
  const newer =
    release.data &&
    release.data.version.localeCompare(version, undefined, { numeric: true }) >
      0;
  const device = useQuery({
    enabled: about,
    queryKey: ["about-device"],
    queryFn: () =>
      invoke<{ os: string; cpu: string; ram: number; arch: string }>(
        "setup_device",
      ),
  });
  return (
    <Sheet
      title="Settings"
      description="Personalize Ashkeeper on this device."
      close={close}
    >
      {!news && <GenerationMode />}
      {news && (
        <section className="space-y-2 text-sm mb-5">
          <h2 className="font-display text-xl">What’s new · {version}</h2>
          <p>
            Try /calc 15% of 80. Attach a CSV to explore records or a .diff to
            review a patch. These work without a model.
          </p>
          <p>
            Use /code with a source file. Check syntax and simple examples
            before keeping an edit. In a saved project chat, ask /tasks next.
          </p>
          <p>
            Review voice turns before sending, preview memories in Context and
            animate selected parts of an image. Type /help for more.
          </p>
          <details className="space-y-2 text-muted">
            <summary className="cursor-pointer">Earlier releases</summary>
            <p>
              0.161–0.200 · Review code changes and project checklists, read a
              screenshot or navigate Preview and TextEdit on Mac with
              permission.
            </p>
            <p>
              0.111–0.160 · Use /check for a second pass or /team to plan, draft
              and review. Try /keeper camp Aurora to change the sky.
            </p>
            <p>
              0.107–0.110 · Fix a picture, view maps fullscreen and resume
              creative work.
            </p>
            <p>
              0.106 · Stream replies more smoothly and revisit older creations
              by name.
            </p>
            <p>
              0.105 · Compare drawings, expand maps and keep more space for the
              fire.
            </p>
            <p>
              0.104 · Plan illustrations locally and check the render prompt in
              Details.
            </p>
            <p>
              0.103 · Choose models in chat and draw overhead scenes without a
              cave template.
            </p>
            <p>
              0.99–0.102 · Explore changing weather, voice follow-ups and
              battery saving.
            </p>
            <p>
              0.95–0.98 · Explore snow, voice creation, live drafts and Journal
              search.
            </p>
            <p>
              0.91–0.94 · Sit by the fire, open your Journal and talk to the
              Keeper.
            </p>
            <p>
              0.87–0.90 · Choose memories, play adventures and detach your
              workspace.
            </p>
            <p>
              0.83–0.86 · Queue replies, undo turns, pin portraits and verify
              backups.
            </p>
            <p>
              0.79–0.82 · Chat during renders, float the workspace and save
              campaign branches.
            </p>
            <p>
              0.75–0.78 · Create in chat, edit images, mix scenes and manage
              project queues.
            </p>
            <p>
              0.74 · Project recall, campaign updates and backup recovery. Saved
              shared Paint layers require 0.74 or newer.
            </p>
            <p>
              0.73 · Background queues, specialist reviews and long soundscapes.
            </p>
            <p>0.72 · Map layers, printable maps and tabletop exports.</p>
            <p>0.71 · Compare local planners and refer to results by number.</p>
          </details>
        </section>
      )}
      <button
        className={ROW + " mb-2 border border-line"}
        aria-expanded={monitor}
        title="View CPU, memory and local engines"
        onClick={() => showMonitor(!monitor)}
      >
        <Activity className="text-success" size={18} /> System monitor
        <ChevronDown
          size={16}
          className={"ml-auto text-muted " + (monitor ? "rotate-180" : "")}
        />
      </button>
      {monitor && (
        <div className="mb-3">
          <Load detailed />
        </div>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2">
        {(
          [
            [
              "models",
              Boxes,
              "Model library",
              "Download and manage local models",
            ],
            [
              "voice",
              AudioLines,
              "Voice",
              "Dictation, conversation and playback",
            ],
            ["memories", Bookmark, "Memories", "Global and project notes"],
            [
              "data",
              Database,
              "Data and storage",
              "Backups, retention and model folders",
            ],
            [
              "appearance",
              Palette,
              "Appearance and shortcuts",
              "Theme, layout and startup view",
            ],
            ["guide", BookOpen, "Ashkeeper guide", "Read the offline handbook"],
            [
              "setup",
              SlidersHorizontal,
              "Setup",
              "Choose tools and download recommended models",
            ],
            [
              "offline",
              CloudOff,
              "Offline readiness",
              "Check your tools and get missing files",
            ],
            [
              "controls",
              Gauge,
              "Model controls",
              "Context, reply length and performance",
            ],
            [
              "cinders",
              Flame,
              "Cinders",
              "Chat assistants and reusable instructions",
            ],
          ] as const
        )
          .slice(0, more ? undefined : 6)
          .map(([id, Icon, name, detail]) => (
            <button
              key={id}
              title={detail}
              aria-description={detail}
              className={
                ROW + " min-w-0 border border-line text-left hover:border-edge"
              }
              aria-label={name}
              onClick={() => open(id)}
            >
              <Icon
                size={18}
                className={
                  "shrink-0 " +
                  (id === "appearance" || id === "voice"
                    ? "text-lilac"
                    : id === "data" || id === "memories"
                      ? "text-success"
                      : "text-ember")
                }
              />
              <span className="min-w-0 text-balance">{name}</span>
            </button>
          ))}
      </div>
      <button
        className={ROW + " mt-2 text-muted"}
        aria-expanded={more}
        onClick={() => setMore(!more)}
        title="Setup, offline readiness, assistants and model controls"
      >
        <ChevronDown className={more ? "rotate-180" : ""} size={16} />
        {more ? "Fewer settings" : "More settings"}
      </button>
      <details
        className="mt-4 text-sm"
        onToggle={(e) => showAbout(e.currentTarget.open)}
      >
        <summary className="cursor-pointer text-muted">
          About Ashkeeper · v{version}
        </summary>
        {device.data && (
          <p className="my-2 text-caption">
            {device.data.os} {device.data.arch} · {device.data.cpu} ·{" "}
            {Math.round(device.data.ram / 2 ** 30)} GB RAM
          </p>
        )}
        {device.error && <p role="alert">{String(device.error)}</p>}
        <button
          className={ROW}
          title="Export hardware, system load and version without chat text"
          disabled={report.isPending || !device.data}
          onClick={() => report.mutate()}
        >
          <FileJson size={16} /> Save local device report
        </button>
        <p className="text-caption text-muted">
          Includes hardware, system load and version. No conversation text.
        </p>
        {report.error && <p role="alert">{String(report.error)}</p>}
        <button
          className={ROW}
          title="Check for an update online"
          disabled={release.isFetching || download.isPending}
          onClick={() => {
            download.reset();
            void release.refetch();
          }}
        >
          <Download size={16} />{" "}
          {release.isFetching ? "Checking…" : "Check GitHub Releases"}
        </button>
        {release.data && !release.isFetching && !release.error && (
          <div className="my-2 space-y-2">
            <p role="status">
              {newer ? "Update available" : "No newer release"} · v
              {release.data.version}
            </p>
            {newer &&
              (release.data.signed ? (
                <>
                  <button
                    type="button"
                    className={ROW + " text-ember"}
                    disabled={download.isPending}
                    onClick={() => download.mutate(release.data!.version)}
                  >
                    <Download size={16} />
                    {download.isPending
                      ? "Downloading and verifying…"
                      : "Save verified installer"}
                  </button>
                  {download.isPending && (
                    <div className="flex flex-wrap gap-2 items-center">
                      {progress && (
                        <>
                          <progress
                            aria-label="Installer download"
                            max={progress[1] ?? undefined}
                            value={progress[1] ? progress[0] : undefined}
                          />
                          <span>{Math.floor(progress[0] / 1048576)} MB</span>
                        </>
                      )}
                      <button
                        className={ROW}
                        onClick={() =>
                          void invoke("cancel_update").catch(() => {})
                        }
                      >
                        Cancel download
                      </button>
                    </div>
                  )}
                  {download.variables === release.data.version &&
                    download.data && (
                      <p role="status">
                        Signature verified. Back up your data and open the saved
                        installer to update.
                      </p>
                    )}
                  {download.variables === release.data.version &&
                    download.data === false && (
                      <p role="status">
                        Download cancelled. No installer was saved.
                      </p>
                    )}
                  {download.variables === release.data.version &&
                    download.error && (
                      <p role="alert">{String(download.error)}</p>
                    )}
                </>
              ) : (
                <p className="text-muted">
                  Verified downloads are unavailable for this build or release.
                  Check GitHub Releases and back up before upgrading.
                </p>
              ))}
          </div>
        )}
        <label className="block my-3">
          <input
            type="checkbox"
            className={CHECKBOX}
            defaultChecked={localStorage.getItem("check-release") === "yes"}
            onChange={(e) => {
              if (e.target.checked)
                localStorage.setItem("check-release", "yes");
              else localStorage.removeItem("check-release");
            }}
          />{" "}
          Check GitHub for new releases on startup
        </label>
        {release.error && <p role="alert">{String(release.error)}</p>}
        <p>MIT licence · llama.cpp · whisper.cpp · stable-diffusion.cpp</p>
        <button className={ROW} onClick={() => open("offline")}>
          Check installed engines
        </button>
      </details>
    </Sheet>
  );
}

function GenerationMode() {
  const [mode, set] = useState(
    localStorage.getItem("creation.mode") ?? "Automatic",
  );
  const modes = {
    Automatic: "Create in chat. Confirm project changes first.",
    Guided: "Review prompts in chat before generating.",
    Manual: "Use the full review dialog for each request.",
  };
  return (
    <section className="mb-4 space-y-2">
      <h2 className="font-semibold">Creating in chat</h2>
      <div
        className="flex flex-wrap gap-1 rounded-xl bg-sidebar p-1"
        role="group"
        aria-label="Generation mode"
      >
        {Object.entries(modes).map(([m, title]) => {
          const ModeIcon =
            m === "Automatic"
              ? WandSparkles
              : m === "Guided"
                ? ListChecks
                : Settings2;
          return (
            <button
              key={m}
              className={
                ROW +
                " flex-1 justify-center! text-muted! aria-pressed:bg-raised aria-pressed:text-ember!"
              }
              title={title}
              aria-pressed={mode === m}
              onClick={() => {
                localStorage.setItem("creation.mode", m);
                set(m);
              }}
            >
              <ModeIcon size={16} aria-hidden="true" />
              {m}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="text-muted text-caption">
        {modes[mode as keyof typeof modes]}
      </p>
    </section>
  );
}
