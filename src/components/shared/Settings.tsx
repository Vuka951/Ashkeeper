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
}: {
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
          What’s new in {version} · Story checkpoints, audience displays,
          waveforms and master effects.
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
