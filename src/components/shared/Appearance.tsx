import { Keyboard, Palette, LayoutPanelLeft } from "lucide-react";
import { useState } from "react";
import { actions } from "./HistoryActions";
import { record, start, step } from "../../lib/utils/editHistory";
import Sheet from "./Sheet";
import { LABELED_FIELD, BUTTON } from "../../lib/constants/styles";

import {
  appearance,
  preference,
  choices,
  keys,
} from "../../lib/utils/appearance";
export { appearance, preference };

export default function Appearance({ close }: { close: () => void }) {
  const fields = [
    ...keys.map((k) => "appearance." + k),
    "side.width",
    "tools.width",
  ];
  const snapshot = () => fields.map((k) => localStorage.getItem(k));
  const [history, save] = useState(() => start(snapshot()));
  function apply(next: typeof history) {
    // Leave unrelated settings and later manual sidebar resizes intact.
    fields.forEach((key, i) => {
      const value = next.present[i];
      if (localStorage.getItem(key) === value) return;
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    });
    appearance();
    window.dispatchEvent(new Event("tools-width"));
    save(next);
  }
  function change(index?: number, value?: string) {
    const current = snapshot();
    const before = current.every((v, i) => history.present[i] === v)
      ? history
      : start(current);
    const next = current.map((old, i) =>
      index === undefined ? null : i === index ? (value ?? null) : old,
    );
    if (next.every((v, i) => current[i] === v)) return;

    apply(record(before, next));
  }
  const mod = navigator.platform.includes("Mac") ? "⌘" : "Ctrl";
  return (
    <Sheet
      title="Appearance and shortcuts"
      description="Changes apply immediately on this device."
      close={close}
    >
      <div className="grid grid-cols-2 gap-3 text-sm">
        {(
          [
            ["Look and feel", Palette, keys.slice(0, 7)],
            ["Navigation", LayoutPanelLeft, keys.slice(7, 9)],
            ["Shortcuts · " + mod + " + key", Keyboard, keys.slice(9)],
          ] as const
        ).map(([name, Icon, fields]) => (
          <section className="col-span-2 grid grid-cols-2 gap-3" key={name}>
            <h2 className="col-span-2 flex items-center gap-2 font-semibold">
              <Icon size={16} className="text-ember" />
              {name}
            </h2>
            {fields.map((k) => (
              <label key={k}>
                {choices[k][0]}{" "}
                {k === "accent" && (
                  <span
                    aria-hidden="true"
                    className="inline-block size-3 rounded-full bg-ember"
                  />
                )}
                <select
                  title={
                    k === "energy"
                      ? "Automatic pauses decorative motion on battery or after 45 seconds of inactivity. Saver always pauses it. Full respects your motion settings."
                      : choices[k][0] + " · " + preference(k)
                  }
                  value={preference(k)}
                  className={LABELED_FIELD}
                  onChange={(e) => {
                    change(keys.indexOf(k), e.target.value);
                  }}
                >
                  {choices[k].slice(1).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            ))}
          </section>
        ))}
      </div>
      <p className="my-3 text-caption text-muted">
        Drag the sidebar edge to resize. Press Escape to exit focus mode.
      </p>
      <div className="flex flex-wrap gap-4">
        <button
          className={BUTTON + " min-h-control text-ember"}
          onClick={() => change()}
        >
          Restore defaults
        </button>
        {actions(history, "appearance change", (redo) => {
          const current = snapshot();
          if (current.some((v, i) => history.present[i] !== v))
            return save(start(current));
          apply(step(history, redo));
        })}
      </div>
    </Sheet>
  );
}
