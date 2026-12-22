import { Keyboard, Palette, LayoutPanelLeft } from "lucide-react";
import { useState } from "react";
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
  const [, refresh] = useState(0);
  function update() {
    appearance();
    refresh((n) => n + 1);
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
            ["Look and feel", Palette, keys.slice(0, 6)],
            ["Navigation", LayoutPanelLeft, keys.slice(6, 8)],
            ["Shortcuts · " + mod + " + key", Keyboard, keys.slice(8)],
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
                  title={choices[k][0] + " · " + preference(k)}
                  value={preference(k)}
                  className={LABELED_FIELD}
                  onChange={(e) => {
                    localStorage.setItem("appearance." + k, e.target.value);
                    update();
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
      <button
        className={BUTTON + " text-ember"}
        onClick={() => {
          keys.forEach((k) => localStorage.removeItem("appearance." + k));
          localStorage.removeItem("side.width");
          update();
        }}
      >
        Restore defaults
      </button>
    </Sheet>
  );
}
