import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
type Frame = {
  title: string;
  description: string;
  dialogue: string;
  image: string | null;
};
export function Audience() {
  const [frame, set] = useState<Frame>();
  useEffect(() => {
    let last = 0,
      live = true,
      timer: number;
    async function poll() {
      try {
        const [rev, data] = await invoke<[number, Frame | null]>("read_stage", {
          last,
        });
        if (live && rev !== last) {
          last = rev;
          set(data ?? undefined);
        }
      } catch {
        set(undefined);
        last = 0;
      }
      if (live) timer = window.setTimeout(poll, 400);
    }
    void poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);
  return (
    <main className="h-dvh overflow-auto grid content-center justify-items-center text-center bg-black text-white gap-5 p-6">
      {frame && (
        <article
          key={JSON.stringify([frame.title, frame.description, frame.dialogue])}
          className="stage-enter space-y-4 max-w-6xl"
        >
          <h1 className="font-display text-4xl">{frame.title}</h1>
          {frame.image && (
            <img
              className="max-h-[65dvh] object-contain mx-auto"
              src={frame.image}
              alt={frame.title}
            />
          )}
          <p className="whitespace-pre-wrap text-2xl">{frame.description}</p>
          <p className="text-xl text-ember italic">{frame.dialogue}</p>
        </article>
      )}
    </main>
  );
}
export function Presenter({
  entry,
}: {
  entry: {
    name: string;
    description: string;
    dialogue?: string;
    image?: number;
    art?: string;
    notes?: string;
    fog?: number[];
  };
}) {
  const [screen, pick] = useState(""),
    [reveal, mode] = useState("Everything");
  const displays = useQuery({
    queryKey: ["stage_displays"],
    queryFn: () => invoke<string[]>("stage_displays"),
    staleTime: 0,
  });
  const output = useMutation({
    mutationFn: async (cmd: string) => {
      let frame: Frame | null = null;
      if (cmd === "present") {
        let image =
          entry.art ??
          (entry.image
            ? "data:image/png;base64," +
              (await invoke<string>("canvas_image", { id: entry.image }))
            : null);
        if (image && entry.fog?.length) {
          const img = new Image();
          img.src = image;
          await img.decode();
          const mask = document.createElement("canvas");
          mask.width = img.naturalWidth;
          mask.height = img.naturalHeight;
          const ctx = mask.getContext("2d")!;
          ctx.drawImage(img, 0, 0);
          ctx.fillStyle = "#101216";
          for (const n of entry.fog)
            ctx.fillRect(
              Math.floor(((n % 10) * mask.width) / 10),
              Math.floor((Math.floor(n / 10) * mask.height) / 10),
              Math.ceil(mask.width / 10) + 1,
              Math.ceil(mask.height / 10) + 1,
            );
          image = mask.toDataURL("image/jpeg", 0.95);
        }
        frame = {
          title: entry.name,
          description: reveal === "Artwork" ? "" : entry.description,
          dialogue: reveal === "Everything" ? (entry.dialogue ?? "") : "",
          image,
        };
      }
      if (cmd === "blank")
        frame = { title: "", description: "", dialogue: "", image: null };
      await invoke("show_stage", {
        frame,
        monitor: screen === "" ? null : Number(screen),
      });
    },
  });
  return (
    <details className="space-y-3">
      <summary className="cursor-pointer text-ember">Audience window</summary>
      <p>
        The audience sees only what you send. Changes stay here until you send
        again. Close the window to end the presentation.
      </p>
      {entry.notes && <p>Presenter notes · {entry.notes}</p>}
      <label className="block">
        Audience display
        <select
          className={LABELED_FIELD}
          value={screen}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">Separate window</option>
          {displays.data?.map((s, i) => (
            <option key={i} value={i}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        Reveal
        <select
          className={LABELED_FIELD}
          value={reveal}
          onChange={(e) => mode(e.target.value)}
        >
          {["Artwork", "Artwork and description", "Everything"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {["present", "blank", "close"].map((cmd, i) => (
        <button
          key={cmd}
          disabled={output.isPending}
          className={BUTTON}
          onClick={() => output.mutate(cmd)}
        >
          {["Send to audience", "Black out", "Close audience"][i]}
        </button>
      ))}
      {output.error && <p role="alert">{String(output.error)}</p>}
    </details>
  );
}
