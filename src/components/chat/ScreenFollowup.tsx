import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { readAttachment } from "../../lib/utils/files";
import { reviewScreens, samePixels } from "../../lib/utils/screenChanges";
import type { Box } from "../../lib/utils/screenCapture";
import { Comparison } from "./ScreenPair";

export default function ScreenFollowup({
  image,
  box,
}: {
  image: HTMLCanvasElement;
  box: Box;
}) {
  const [active, toggle] = useState(false);
  const load = useMutation({
    gcTime: 0,
    mutationFn: async (file: File) => {
      if (!/\.(png|jpe?g|webp)$/i.test(file.name))
        throw Error("Choose a PNG, JPEG or WebP screenshot.");
      const attachment = await readAttachment(file);
      const picture = attachment.images?.[0];
      if (!picture?.png) throw Error("Choose a readable screenshot.");
      const { frame } = await reviewScreens([picture], "");
      if (frame.width !== image.width || frame.height !== image.height)
        throw Error(
          "Choose a screenshot with the same dimensions and window layout.",
        );
      if (samePixels(image, frame, box))
        throw Error(
          "Selected pixels are identical. Check the source or try a newer screenshot.",
        );
      return frame;
    },
  });
  return (
    <section aria-label="Follow-up check" className="text-sm">
      <button
        type="button"
        className={BUTTON + " min-h-control text-ember"}
        aria-expanded={active}
        onClick={() => {
          toggle(!active);
          load.reset();
        }}
      >
        {active ? "Discard follow-up" : "Check another screenshot"}
      </button>
      {active && (
        <>
          <p className="text-muted">
            Choose a later screenshot of this area. Check the source and capture
            time yourself. The second image stays out of the draft.
          </p>
          <label className="block">
            Later screenshot
            <input
              className={LABELED_FIELD}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={load.isPending}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) load.mutate(file);
              }}
            />
          </label>
          {load.error && <p role="alert">{String(load.error)}</p>}
          {load.isPending && <p role="status">Checking dimensions…</p>}
          {load.data && (
            <Comparison first={image} second={load.data} box={box} />
          )}
        </>
      )}
    </section>
  );
}
