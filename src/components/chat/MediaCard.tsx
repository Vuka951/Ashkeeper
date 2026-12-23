import ArtView from "./ArtView";
import { lazy, Suspense } from "react";
const ImageEditor = lazy(() => import("./ImageEditor"));
import PairView from "./PairView";
import AudioTools, { type PlayAction } from "./AudioTools";
import { lyricSubtitles } from "../../lib/utils/plan";
import { exportFile } from "../../lib/utils/export";
import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import type { Message } from "../../lib/types/chat";
import { mediaDrag } from "./MediaDrag";
import { beginDrag, clearDrag } from "./shelfDrag";
import {
  Columns2,
  GripVertical,
  Brush,
  Download,
  FolderOpen,
  RotateCcw,
  ImagePlus,
  WandSparkles,
} from "lucide-react";

import { imageEngine } from "../../lib/utils/toolPreferences";
import { TryImage, TryMusic } from "../models/MediaModelMenu";
export type Regenerate = (
  prompt: string,
  source?: import("../../lib/queries/useCanvas").Scene,
  engine?: import("../../lib/utils/toolPreferences").ImageEngine,
  correction?: { id: string; note: string },
) => void;
export default function MediaCard({
  regenerate,
  post,
  reuse,
  act,
  chat,
  message,
  eager,
  previousImage,
  temporary,
}: {
  post?: (
    image: import("../../lib/types/chat").Picture,
    prompt: string,
  ) => void;
  regenerate?: Regenerate;
  reuse: (images: NonNullable<Message["images"]>) => void;
  act: PlayAction;
  chat: string;
  message: Message;
  previousImage?: import("../../lib/types/chat").Picture;
  eager: boolean;
  temporary: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, show] = useState(false),
    [editing, edit] = useState(false),
    [comparing, compare] = useState(false),
    [large, expand] = useState(false);
  const [url, set] = useState("");
  const m = message.media!,
    audio = m.kind === "audio",
    picture = message.images?.[0];
  useEffect(() => {
    let release: number | undefined;
    const node = ref.current!;
    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(release);
        if (entry.isIntersecting) show(true);
        else if (!audio) release = window.setTimeout(() => show(false), 15000);
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => {
      window.clearTimeout(release);
      observer.disconnect();
    };
  }, [audio]);
  // Moving to an empty query releases the full PNG when its last viewer leaves.
  const active = visible || eager || editing;
  const data = useQuery({
    enabled: active,
    queryKey: [
      active ? "chat-result" : "unloaded-result",
      chat,
      m.kind,
      m.id,
      picture?.id,
      m.transient ? message.timestamp : undefined,
    ],
    staleTime: Infinity,
    gcTime: 0,
    retry: 2,
    queryFn: async () => {
      if (!audio) {
        const image =
          picture?.png ??
          (await invoke<string>("chat_image", { chat, id: picture?.id }));
        if (!image) throw Error("Waiting for the chat image");
        return image;
      }
      if (m.transient)
        return Uint8Array.from(atob(m.transient), (s) => s.charCodeAt(0))
          .buffer;
      return await invoke<ArrayBuffer>(
        temporary ? "studio_audio" : "chat_audio",
        { chat, id: m.id },
      );
    },
  });
  useEffect(() => {
    if (!data.data || typeof data.data === "string") return;
    const src = URL.createObjectURL(
      new Blob([data.data], { type: "audio/wav" }),
    );
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [data.data]);
  const scene = picture?.canvas?.scene;
  const engine = scene?.checkpoint ?? scene?.variant;
  const music =
    audio &&
    !m.lyrics &&
    message.audio?.[0]?.kind === "music" &&
    message.audio[0].seconds >= 10;
  const takes = useQuery({
    queryKey: ["studio-history"],
    enabled: !!url && audio && !temporary && !m.transient && m.id > 0,
    staleTime: 10000,
    queryFn: () =>
      invoke<import("../../lib/queries/useStudio").RecordTake[]>(
        "studio_history",
      ),
  });
  const take = takes.data?.find(
    (t) => t.id === m.id && t.seed === message.audio?.[0]?.seed,
  );
  const lyrics = message.media?.lyrics;
  const subtitles = useMutation({
    mutationFn: () =>
      exportFile("srt", lyricSubtitles(lyrics!, message.audio![0].seconds)),
  });
  const save = useMutation({
    mutationFn: async (launch: boolean) => {
      const bytes = data.data!;
      const encoded =
        typeof bytes === "string"
          ? bytes
          : await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onerror = () => reject(reader.error);
              reader.onload = () =>
                resolve(String(reader.result).split(",")[1]);
              reader.readAsDataURL(new Blob([bytes]));
            });
      return invoke<boolean>("export_media", {
        kind: audio ? "wav" : "png",
        data: encoded,
        launch,
      });
    },
  });
  const src =
    typeof data.data === "string"
      ? "data:image/png;base64," + data.data
      : picture?.thumb;
  return (
    <div
      ref={ref}
      data-creation={m.kind}
      data-creation-editing={editing || undefined}
      data-creation-large={large || comparing || editing || undefined}
      className="space-y-2 min-h-16"
    >
      {data.error && (
        <p role="alert">Could not load saved media. {String(data.error)}</p>
      )}
      {audio
        ? url &&
          message.audio?.[0] &&
          data.data instanceof ArrayBuffer && (
            <AudioTools
              act={act}
              source={data.data}
              url={url}
              message={message}
              chat={temporary ? undefined : chat}
            />
          )
        : src &&
          !editing &&
          !(comparing && previousImage) && (
            <button
              className={
                large
                  ? "block cursor-zoom-out w-full"
                  : "block cursor-zoom-in max-w-full"
              }
              draggable={!!picture && typeof data.data === "string"}
              onDragEnd={clearDrag}
              onDragStart={(e) => {
                if (!picture || typeof data.data !== "string") {
                  e.preventDefault();
                  return;
                }
                const png = data.data;
                e.dataTransfer.clearData();
                e.dataTransfer.effectAllowed = "copy";
                beginDrag(
                  e.dataTransfer,
                  async () => ({
                    name: picture.name,
                    text: "",
                    images: [{ ...picture, png }],
                  }),
                  !temporary && m.id > 0 && picture.canvas?.scene
                    ? {
                        id: m.id,
                        request: picture.canvas.scene,
                        seconds: 0,
                        created: message.timestamp ?? 0,
                        thumbnail: picture.thumb.split(",")[1] ?? "",
                      }
                    : undefined,
                );
              }}
              aria-expanded={large}
              title={large ? "Reduce image" : "Enlarge image in chat"}
              onClick={() => {
                expand(!large);
                requestAnimationFrame(() =>
                  ref.current?.scrollIntoView({ block: "start" }),
                );
              }}
            >
              <img
                className={large ? "w-full rounded-lg" : "max-h-96 rounded-lg"}
                decoding="async"
                src={src}
                draggable={false}
                alt={m.prompt}
              />
            </button>
          )}
      {m.check &&
        typeof m.check.note === "string" &&
        !editing &&
        !comparing && (
          <details open={!m.check.match} className="text-sm text-muted">
            <summary
              className="cursor-pointer"
              title="Local vision can make mistakes"
            >
              {m.check.match ? "Keeper’s image check" : "Possible mismatch"}
            </summary>
            <p>{m.check.note}</p>
            {m.check.match === false && !audio && picture?.id && (
              <button
                type="button"
                className={ACTION + " mt-2"}
                disabled={!regenerate}
                title="Use the local review to redraw once, keeping the original"
                onClick={() =>
                  regenerate?.(
                    m.prompt,
                    scene,
                    imageEngine(engine) ? engine : undefined,
                    { id: picture.id, note: m.check!.note },
                  )
                }
              >
                <WandSparkles size={16} aria-hidden /> Fix it
              </button>
            )}
          </details>
        )}
      {comparing && previousImage && src && !editing && (
        <PairView
          key={previousImage.id}
          chat={chat}
          active={active}
          previous={previousImage}
          currentModel={picture?.canvas?.scene?.model_name}
          source={src}
          prompt={m.prompt}
        />
      )}
      {!audio && !editing && (
        <div className="flex flex-wrap items-center gap-x-4 text-ember">
          {src && !comparing && (
            <ArtView kind="image">
              <img src={src} alt={m.prompt} draggable={false} />
            </ArtView>
          )}
          {typeof data.data === "string" && (
            <button
              className={BUTTON + " min-h-control text-ember"}
              title="Crop, restore, replace, or keep a character in a new scene"
              onClick={() => {
                compare(false);
                edit(true);
                requestAnimationFrame(() =>
                  ref.current?.scrollIntoView({ block: "start" }),
                );
              }}
            >
              <Brush size={16} /> Edit image
            </button>
          )}
          {previousImage && src && (
            <button
              type="button"
              className={BUTTON + " min-h-control"}
              title="Compare this picture with the previous drawing in this chat"
              aria-pressed={comparing}
              onClick={() => {
                compare(!comparing);
                requestAnimationFrame(() =>
                  ref.current?.scrollIntoView({ block: "start" }),
                );
              }}
            >
              <Columns2 size={16} />{" "}
              {comparing ? "Close comparison" : "Compare"}
            </button>
          )}
        </div>
      )}
      {typeof data.data === "string" && editing && (
        <Suspense fallback={<span role="status">Opening editor…</span>}>
          <ImageEditor
            close={() => edit(false)}
            key={picture?.id}
            temporary={temporary}
            src={src!}
            prompt={m.prompt}
            sourceScene={picture?.canvas?.scene}
            onPost={
              post
                ? (pic) => {
                    post(pic, m.prompt);
                    edit(false);
                  }
                : undefined
            }
            onUse={regenerate ? (pic) => reuse([pic]) : undefined}
          />
        </Suspense>
      )}
      <div className="flex flex-wrap gap-4 text-ember">
        {audio &&
          !temporary &&
          !m.transient &&
          m.id > 0 &&
          message.audio?.[0]?.id === m.id &&
          take &&
          url && (
            <span
              className="inline-flex cursor-grab items-center gap-1 text-caption text-muted"
              {...mediaDrag(
                take,
                "Drag this take to chat, Studio or its project board",
              )}
            >
              <GripVertical size={15} />
              Drag take
            </span>
          )}
        {music && active && (
          <TryMusic
            current={m.musicEngine}
            run={regenerate ? (id) => act(message, "variation", id) : undefined}
          />
        )}
        {!audio && picture && (
          <>
            {scene && active && (
              <TryImage
                current={scene.checkpoint ?? scene.variant}
                seed={
                  scene.seed >= 0 && scene.seed <= 2147483647
                    ? scene.seed
                    : undefined
                }
                run={
                  regenerate
                    ? (id) => regenerate(m.prompt, scene, id)
                    : undefined
                }
              />
            )}
            <button
              className={BUTTON + " min-h-control"}
              disabled={!regenerate}
              onClick={() => regenerate?.(m.prompt, scene)}
              title="New version with a fresh seed"
            >
              <RotateCcw size={15} />
              Regenerate
            </button>
            <button
              className={BUTTON + " min-h-control"}
              disabled={!regenerate}
              onClick={() => reuse([picture])}
              title="Attach this image and describe your changes"
            >
              <ImagePlus size={15} />
              Use as reference
            </button>
          </>
        )}
        <button
          className={BUTTON + " min-h-control"}
          disabled={!data.data || save.isPending}
          title="Save a copy on this device"
          onClick={() => save.mutate(false)}
        >
          <Download size={15} />
          <span
            className={
              localStorage.getItem("creation.mode") === "Manual"
                ? ""
                : "sr-only"
            }
          >
            Save {audio ? "WAV" : "PNG"}
          </span>
        </button>
        <button
          className={BUTTON + " min-h-control"}
          disabled={!data.data || save.isPending}
          title="Save and open in the default app"
          onClick={() => save.mutate(true)}
        >
          <FolderOpen size={15} />
          <span
            className={
              localStorage.getItem("creation.mode") === "Manual"
                ? ""
                : "sr-only"
            }
          >
            Save and open locally
          </span>
        </button>
        {lyrics && message.audio?.[0] && (
          <button
            className={BUTTON + " min-h-control"}
            disabled={subtitles.isPending}
            onClick={() => subtitles.mutate()}
          >
            Save lyrics SRT · estimated timing
          </button>
        )}
        <span
          className="self-center text-caption text-muted"
          title="Reusing a seed helps reproduce a result"
        >
          Seed {m.seed}
        </span>
      </div>
      {subtitles.error && <p role="alert">{String(subtitles.error)}</p>}
      {save.error && <p role="alert">{String(save.error)}</p>}
    </div>
  );
}
