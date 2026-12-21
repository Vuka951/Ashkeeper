import { LABELED_FIELD, BUTTON } from "../../lib/constants/styles";
import type { CanvasState, Controls } from "../../lib/queries/useCanvas";

export function dimensions({ controls: c, xl }: CanvasState) {
  if (c.size) return c.size.join(" × ");
  const [short, long] = xl ? [832, 1216] : [512, 768];
  return c.landscape
    ? long + " × " + short
    : c.portrait
      ? short + " × " + long
      : xl
        ? "1024 × 1024"
        : "512 × 512";
}

export default function Generation({ canvas: a }: { canvas: CanvasState }) {
  const c = a.controls;
  const set = (change: Controls) => a.configure({ ...c, ...change });
  const draft =
    a.quick && !a.checkpoint && !a.community && a.model.id === "dreamshaper";
  const options = a.compatible.filter((m) => m.id !== a.community?.id);
  const second = options.find((m) => m.id === c.second);
  function number(
    key: "steps" | "guidance" | "strength" | "second_strength",
    label: string,
    min: number,
    max: number,
    step: number,
    placeholder: number,
  ) {
    return (
      <label>
        {label}
        <input
          className={LABELED_FIELD}
          type="number"
          min={min}
          max={max}
          step={step}
          placeholder={String(placeholder)}
          value={c[key] ?? ""}
          onChange={(e) =>
            set({ [key]: e.target.value ? Number(e.target.value) : undefined })
          }
        />
      </label>
    );
  }
  return (
    <details>
      <summary className="cursor-pointer text-ember">
        Generation settings · {dimensions(a)}
        {a.count > 1 ? " × " + a.count : ""}
      </summary>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label>
          Aspect ratio
          <select
            className={LABELED_FIELD}
            value={
              c.size
                ? "custom"
                : c.landscape
                  ? "landscape"
                  : c.portrait
                    ? "portrait"
                    : "square"
            }
            onChange={(e) =>
              set({
                size: e.target.value === "custom" ? [512, 512] : undefined,
                landscape: e.target.value === "landscape",
                portrait: e.target.value === "portrait",
              })
            }
          >
            <option value="square">Square</option>
            <option value="landscape">Landscape</option>
            <option value="portrait">Portrait</option>
            <option value="custom">Custom</option>
          </select>
        </label>
        <label>
          Variations
          <select
            className={LABELED_FIELD}
            value={a.count}
            onChange={(e) => a.setCount(Number(e.target.value))}
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {c.size &&
          ["Width", "Height"].map((name, i) => (
            <label key={name}>
              {name}
              <select
                className={LABELED_FIELD}
                value={c.size![i]}
                onChange={(e) =>
                  set({
                    size: i
                      ? [c.size![0], Number(e.target.value)]
                      : [Number(e.target.value), c.size![1]],
                  })
                }
              >
                {Array.from({ length: 21 }, (_, n) => 256 + 64 * n).map((n) => (
                  <option disabled={n * c.size![1 - i] > 1048576} key={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          ))}
        <label className="col-span-2">
          Negative prompt
          <textarea
            maxLength={1000}
            className={LABELED_FIELD}
            placeholder="Details to avoid"
            value={c.negative ?? ""}
            onChange={(e) => set({ negative: e.target.value })}
          />
        </label>
        {draft ? (
          <p className="col-span-2 text-muted">
            Quick draft fixes steps at 4 and guidance at 1.
          </p>
        ) : (
          <>
            {number(
              "steps",
              "Steps",
              1,
              50,
              1,
              a.checkpoint ? 16 : a.model.id === "turbo" ? 4 : 6,
            )}
            {number(
              "guidance",
              "Guidance (CFG)",
              1,
              20,
              0.1,
              a.checkpoint ? 7.5 : a.model.id === "turbo" ? 1 : 1.5,
            )}
          </>
        )}
        {a.community && (
          <>
            {number("strength", "LoRA strength", 0.1, 2, 0.1, 1)}
            {!!options.length && (
              <label>
                Second LoRA
                <select
                  className={LABELED_FIELD}
                  value={second?.id ?? ""}
                  onChange={(e) => set({ second: e.target.value || undefined })}
                >
                  <option value="">None</option>
                  {options.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {second &&
              number("second_strength", "Second strength", 0.1, 2, 0.1, 1)}
          </>
        )}
        <label className="col-span-2">
          Additional prompts · one per line
          <textarea
            className={LABELED_FIELD}
            value={a.queue}
            onChange={(e) => a.queuePrompts(e.target.value)}
          />
        </label>
        <p className="col-span-2">{a.total} images queued · maximum 12</p>
        <p className="col-span-2 text-caption text-muted">
          Variations use consecutive seeds. Negative prompts work best with
          guidance above 1.
        </p>
        <button
          type="button"
          className={BUTTON + " col-span-2 text-ember"}
          onClick={() => {
            a.configure({});
            a.setCount(1);
            a.queuePrompts("");
          }}
        >
          Reset generation settings
        </button>
      </div>
    </details>
  );
}
