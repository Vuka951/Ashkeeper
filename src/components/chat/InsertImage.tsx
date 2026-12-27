import { useMutation } from "@tanstack/react-query";
import { useState, useRef, useLayoutEffect } from "react";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { readAttachment } from "../../lib/utils/files";
import { captureSize } from "../../lib/utils/screenCapture";
import { insertBounds, snapshotMask } from "../../lib/utils/pixelSelection";
import { surface } from "../canvas/Drawing";

async function openImage(file: File) {
  if (!/\.(png|jpe?g|webp)$/i.test(file.name))
    throw Error("Choose a PNG, JPEG or WebP image.");
  const data = (await readAttachment(file)).images?.[0].png;
  if (!data) throw Error("Could not read the selected image.");
  const img = new Image();
  img.src = "data:image/png;base64," + data;
  await img.decode();
  return img;
}
export default function InsertImage({
  base,
  mask,
  apply,
}: {
  base: HTMLCanvasElement;
  mask: () => HTMLCanvasElement;
  apply: (next: HTMLCanvasElement) => void;
}) {
  const source = useMutation({ gcTime: 0, mutationFn: openImage });
  const [preview, set] = useState<{
    image: HTMLCanvasElement;
    alpha: Uint8Array;
  }>();
  const [error, warn] = useState("");
  const ref = useRef<HTMLCanvasElement>(null);
  const [w, h] = captureSize(base.width, base.height, 512);
  useLayoutEffect(() => {
    if (preview && ref.current) {
      const c = ref.current.getContext("2d")!;
      c.clearRect(0, 0, w, h);
      c.drawImage(preview.image, 0, 0, w, h);
    }
  }, [preview, w, h]);
  function show(cover: boolean) {
    if (!source.data) return;
    try {
      const layer = mask();
      const alpha = snapshotMask(layer.getContext("2d")!);
      const area = insertBounds(
        alpha,
        base.width,
        source.data.naturalWidth,
        source.data.naturalHeight,
        cover,
      );
      const image = surface(base.width, base.height);
      const ctx = image.getContext("2d")!;
      ctx.drawImage(source.data, area.left, area.top, area.w, area.h);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(layer, 0, 0);
      ctx.globalCompositeOperation = "destination-over";
      ctx.drawImage(base, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      set({ image, alpha });
      warn("");
    } catch (error) {
      set(undefined);
      warn(String(error));
    }
  }
  function accept() {
    if (!preview) return;
    const alpha = snapshotMask(mask().getContext("2d")!);
    if (
      alpha.length !== preview.alpha.length ||
      alpha.some((n, i) => n !== preview.alpha[i])
    ) {
      set(undefined);
      warn("The selection changed. Preview the placement again.");
      return;
    }
    apply(preview.image);
  }
  const button = BUTTON + " min-h-control text-ember";
  return (
    <details
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          source.reset();
          set(undefined);
          warn("");
        }
      }}
    >
      <summary className="cursor-pointer text-ember">
        Place an image in the selection
      </summary>
      <section aria-label="Image placement" className="space-y-2">
        <label className="block">
          Local image
          <input
            type="file"
            className={LABELED_FIELD}
            accept="image/png,image/jpeg,image/webp"
            disabled={source.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) {
                set(undefined);
                warn("");
                source.mutate(file);
              }
            }}
          />
        </label>
        {(error || source.error) && (
          <p role="alert">{error || String(source.error)}</p>
        )}
        {source.data && (
          <div className="flex flex-wrap gap-x-3 items-center">
            <button type="button" className={button} onClick={() => show(true)}>
              Preview cover
            </button>
            <button
              type="button"
              className={button}
              onClick={() => show(false)}
            >
              Preview fit
            </button>
            <span className="text-muted">
              Centered inside your mask. The source keeps its proportions.
            </span>
          </div>
        )}
        {preview && (
          <>
            <canvas
              aria-label="Placement preview"
              className="max-w-full max-h-80"
              ref={ref}
              width={w}
              height={h}
            />
            <button type="button" className={ACTION} onClick={accept}>
              Apply placement
            </button>
          </>
        )}
      </section>
    </details>
  );
}
