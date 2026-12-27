import ScreenDifferences from "./ScreenDifferences";
import { useLayoutEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { BUTTON } from "../../lib/constants/styles";
import { captureSize, type Box } from "../../lib/utils/screenCapture";

type Pair = {
  first: () => Promise<HTMLCanvasElement>;
  second: HTMLCanvasElement;
  box: Box;
};
function Preview({
  image,
  box,
  label,
}: {
  image: HTMLCanvasElement;
  box: Box;
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [width, height] = captureSize(box.w, box.h, 640);
  useLayoutEffect(() => {
    ref
      .current!.getContext("2d")!
      .drawImage(image, box.left, box.top, box.w, box.h, 0, 0, width, height);
  }, [image, box, width, height]);
  return (
    <figure className="min-w-0">
      <figcaption className="text-muted">{label}</figcaption>
      <canvas
        aria-label={label + " selection"}
        ref={ref}
        width={width}
        height={height}
        className="block max-w-full max-h-[35dvh]"
      />
    </figure>
  );
}

export default function ScreenPair({ first, second, box }: Pair) {
  const before = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      const frame = await first();
      if (frame.width !== second.width || frame.height !== second.height)
        throw Error("Images changed. Reopen the comparison.");
      return frame;
    },
  });
  return (
    <section aria-label="Compare selected pixels" className="text-sm">
      <button
        className={BUTTON + " min-h-control text-ember"}
        type="button"
        aria-expanded={!!before.data}
        disabled={before.isPending}
        onClick={() => (before.data ? before.reset() : before.mutate())}
      >
        {before.data ? "Close comparison" : "Compare same area"}
      </button>
      {before.error && <p role="alert">{String(before.error)}</p>}
      {before.data && (
        <Comparison first={before.data} second={second} box={box} />
      )}
    </section>
  );
}

export function Comparison({
  first,
  second,
  box,
}: {
  first: HTMLCanvasElement;
  second: HTMLCanvasElement;
  box: Box;
}) {
  return (
    <>
      <div className="grid gap-3 grid-cols-2">
        <Preview image={first} box={box} label="First image" />
        <Preview image={second} box={box} label="Second image" />
      </div>
      <p className="text-muted">
        These crops use identical coordinates. Check that the windows line up.
      </p>
      <ScreenDifferences first={first} second={second} box={box} />
    </>
  );
}
