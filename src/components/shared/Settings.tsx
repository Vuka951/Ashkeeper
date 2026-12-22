import { useState } from "react";
import { CHECKBOX } from "../../lib/constants/styles";
import { exportFile } from "../../lib/utils/export";
import { useMutation } from "@tanstack/react-query";
import { version } from "../../../package.json";
import { invoke } from "@tauri-apps/api/core";
import { useQuery } from "@tanstack/react-query";
import {
  CloudOff,
  Database,
  Gauge,
  SlidersHorizontal,
  AudioLines,
  Bookmark,
  Boxes,
  Flame,
  BookOpen,
  ChevronRight,
} from "lucide-react";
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
    queryFn: () => invoke<string>("latest_release"),
  });
  const device = useQuery({
    queryKey: ["about-device"],
    queryFn: () =>
      invoke<{ os: string; cpu: string; ram: number; arch: string }>(
        "setup_device",
      ),
  });
  return (
    <Sheet
      title="Settings"
      description="Choose your tools and what the Keeper remembers."
      close={close}
    >
      {!news && <GenerationMode />}
      {news && (
        <section className="space-y-2 text-sm mb-5">
          <h2 className="font-display text-xl">What’s new · {version}</h2>
          <p>
            0.75 · Generate in chat. Choose Automatic, Guided or Manual in
            Settings.
          </p>
          <p>
            0.74 · Advance campaign time from chat, browse backups and check
            storage in Data and storage. Large Paint layers now share storage
            across saves. Once saved, this library requires 0.74 or newer.
          </p>
          <p>
            0.73 · Run a queue in the background. Add a specialist brief and
            review, or export long soundscapes in Studio.
          </p>
          <p>
            0.72 · Open a map to toggle layers or export a printable or tabletop
            copy. Paint can isolate subjects on macOS 14 and later.
          </p>
          <p>
            0.71 · Refer to earlier results by number and compare local planning
            models in Model controls.
          </p>
        </section>
      )}
      {(
        [
          [
            "offline",
            CloudOff,
            "Offline readiness",
            "Check your tools and get missing files",
          ],
          [
            "models",
            Boxes,
            "Model library",
            "Download and manage local models",
          ],
          [
            "controls",
            Gauge,
            "Model controls",
            "Context, reply length and performance",
          ],
          [
            "voice",
            AudioLines,
            "Voice",
            "Dictation, conversation and playback",
          ],
          ["memories", Bookmark, "Memories", "Global and project notes"],
          [
            "cinders",
            Flame,
            "Cinders",
            "Chat assistants and reusable instructions",
          ],
          [
            "setup",
            SlidersHorizontal,
            "Setup",
            "Choose tools and download recommended models",
          ],
          [
            "data",
            Database,
            "Data and storage",
            "Backups, retention and model folders",
          ],
          [
            "appearance",
            SlidersHorizontal,
            "Appearance and shortcuts",
            "Theme, layout and startup view",
          ],
          ["guide", BookOpen, "Ashkeeper guide", "Read the offline handbook"],
        ] as const
      ).map(([id, Icon, name, detail]) => (
        <button
          key={id}
          className={ROW + " py-3 text-left"}
          aria-label={name}
          onClick={() => open(id)}
        >
          <Icon size={18} className="text-ember" />
          <span className="flex-1">
            {name}
            <span className="block text-caption text-muted">{detail}</span>
          </span>
          <ChevronRight size={16} className="text-muted" />
        </button>
      ))}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted">
          About Ashkeeper · v{version}
        </summary>
        {device.data && (
          <p>
            {device.data.os} {device.data.arch} · {device.data.cpu} ·{" "}
            {Math.round(device.data.ram / 2 ** 30)} GB RAM
          </p>
        )}
        <p className="my-3">
          What’s new in {version} · Campaign updates, project recall, Paint
          storage and single-chat recovery. Click the sidebar version for
          details.
        </p>
        <button
          className={ROW}
          disabled={report.isPending}
          onClick={() => report.mutate()}
        >
          Save local device report
        </button>
        <p className="text-caption text-muted">
          Includes hardware, system load and version. No conversation text.
        </p>
        {report.error && <p role="alert">{String(report.error)}</p>}
        <button
          className={ROW}
          disabled={release.isFetching}
          onClick={() => void release.refetch()}
        >
          {release.isFetching ? "Checking…" : "Check GitHub Releases"}
        </button>
        {release.data && (
          <p role="status">
            {release.data.localeCompare(version, undefined, { numeric: true }) >
            0
              ? "Update available"
              : "No newer release"}{" "}
            · v{release.data}. Visit github.com/Vuka951/Ashkeeper/releases for
            installers. Back up your data before upgrading.
          </p>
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
    Automatic:
      "Start local creations in chat. Ask before changing project records.",
    Guided: "Review prompts in chat before generating.",
    Manual: "Use the full review dialog for each request.",
  };
  return (
    <section className="mb-4 space-y-2">
      <h2 className="font-semibold">Creating in chat</h2>
      <div
        className="flex flex-wrap gap-1"
        role="group"
        aria-label="Generation mode"
      >
        {Object.entries(modes).map(([m, title]) => (
          <button
            key={m}
            className={
              ROW +
              " flex-1 justify-center! aria-pressed:bg-hover aria-pressed:text-ember"
            }
            title={title}
            aria-pressed={mode === m}
            onClick={() => {
              localStorage.setItem("creation.mode", m);
              set(m);
            }}
          >
            {m}
          </button>
        ))}
      </div>
      <p className="text-muted text-caption">
        {modes[mode as keyof typeof modes]}
      </p>
    </section>
  );
}
