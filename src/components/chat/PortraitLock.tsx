import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pin, PinOff } from "lucide-react";
import { readWork } from "../../lib/queries/work";
import {
  getPortrait,
  savePortrait,
} from "../../lib/queries/characterReference";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import type { Entry } from "../projects/World";
import { surface } from "../canvas/Drawing";
import { patchBounds } from "../../lib/utils/retouch";

export default function PortraitLock({
  project,
  base,
  selection,
  strength,
}: {
  project: string;
  base: HTMLCanvasElement;
  selection: () => HTMLCanvasElement | null;
  strength: number;
}) {
  const [id, pick] = useState("");
  const client = useQueryClient();
  const characters = useQuery({
    queryKey: ["portrait-list", project],
    queryFn: async () => {
      const list = await readWork<{ value: Entry[] }>(project, "world");
      return (
        list?.value
          .filter((e) => e.type === "Character")
          .map(({ id, name }) => ({ id, name })) ?? []
      );
    },
    staleTime: 0,
    gcTime: 0,
  });
  const key = ["portrait", project, id];
  const current = useQuery({
    queryKey: key,
    enabled: !!id,
    queryFn: () => getPortrait(project, id),
    gcTime: 0,
  });
  const pin = useMutation({
    mutationFn: async (remove: boolean) => {
      if (remove) return savePortrait(project, id, null);
      const scale = Math.min(1, 1024 / Math.max(base.width, base.height));
      const width = Math.max(1, Math.round(base.width * scale)),
        height = Math.max(1, Math.round(base.height * scale));
      const preview = surface(width, height),
        c = preview.getContext("2d")!;
      c.drawImage(base, 0, 0, width, height);
      const source = preview.toDataURL();
      const mask = selection();
      let protectedArea: string | undefined;
      if (mask) {
        const pixels = mask
          .getContext("2d")!
          .getImageData(0, 0, mask.width, mask.height).data;
        patchBounds(pixels, mask.width, mask.height);
        if (!pixels.some((v, i) => i % 4 === 3 && v < 255))
          throw Error("Leave part of the picture unmarked.");
        c.clearRect(0, 0, width, height);
        c.drawImage(mask, 0, 0, width, height);
        c.globalCompositeOperation = "source-in";
        c.fillStyle = "black";
        c.fillRect(0, 0, width, height);
        protectedArea = preview.toDataURL();
      }
      await savePortrait(project, id, {
        source,
        protectedArea,
        denoise: strength,
      });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  if (characters.error) return <p role="alert">{String(characters.error)}</p>;
  if (!characters.data?.length)
    return (
      <p className="text-muted">
        {characters.isPending
          ? "Loading characters…"
          : "Add a character in Scene Builder to reuse a portrait."}
      </p>
    );
  return (
    <fieldset className="min-w-0" disabled={pin.isPending}>
      <label className="block">
        Project character
        <select
          className={LABELED_FIELD}
          value={id}
          onChange={(e) => {
            pick(e.target.value);
            pin.reset();
          }}
        >
          <option value="">Choose a character</option>
          {characters.data.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </label>
      {id && (
        <div className="flex flex-wrap gap-2 items-center">
          {current.data && (
            <img
              src={current.data.source}
              className="size-12 rounded-lg object-contain"
              alt="Pinned portrait"
            />
          )}
          <button
            className={BUTTON + " text-ember min-h-control"}
            title="Save this reference locally for future project images. Paint over a face to protect it."
            disabled={current.isPending || !!current.error}
            onClick={() => pin.mutate(false)}
          >
            <Pin size={16} />
            {current.data ? "Replace portrait" : "Pin portrait"}
          </button>
          {current.data && (
            <button
              className={BUTTON + " min-h-control"}
              title="Remove this saved reference and return to Scene Builder artwork"
              onClick={() => pin.mutate(true)}
            >
              <PinOff size={16} />
              Unpin
            </button>
          )}
        </div>
      )}
      {id && current.data && (
        <p role="status" className="text-muted">
          {current.data.protectedArea ? "Selection protected. " : ""}With
          project memory on, name up to three pinned characters from left to
          right.
        </p>
      )}
      {(current.error || pin.error) && (
        <p role="alert">{String(current.error ?? pin.error)}</p>
      )}
    </fieldset>
  );
}
