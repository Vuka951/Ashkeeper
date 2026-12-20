import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import {
  contexts,
  defaults,
  readProfile,
  valid,
  ranges,
  type Numeric,
} from "../../lib/utils/inference";
import { label } from "../../lib/utils/models";
import type { Model } from "../../lib/types/chat";
import Sheet from "../shared/Sheet";

export default function ModelControls({
  model,
  close,
  manage,
}: {
  model?: Model;
  close: () => void;
  manage: () => void;
}) {
  const [profile, set] = useState(() =>
    model ? readProfile(model.id) : defaults,
  );
  const [reset, clear] = useState(0);
  const [error, fail] = useState("");
  const device = useQuery({
    queryKey: ["controls-device"],
    queryFn: () => invoke<{ ram: number }>("setup_device"),
  });
  const ram = device.data?.ram
    ? Math.round(device.data.ram / 2 ** 30)
    : undefined;
  const runtime = profile.runtime;
  function field(k: Numeric) {
    const [title, min, max, step] = ranges[k];
    const optional = k === "gpu_layers" || k === "seed";
    const value = { ...profile, ...runtime }[k];
    return (
      <label key={k} className="block min-w-0 text-sm">
        {title}
        <input
          type="number"
          step={step}
          min={min}
          max={max}
          required={!optional}
          className={LABELED_FIELD}
          defaultValue={value != null && Number.isFinite(value) ? value : ""}
          placeholder={
            k === "seed"
              ? "Random"
              : k === "gpu_layers"
                ? "Automatic"
                : undefined
          }
          onChange={(event) => {
            const next =
              optional && !event.target.value
                ? null
                : event.target.valueAsNumber;
            set(
              k in runtime
                ? { ...profile, runtime: { ...runtime, [k]: next } }
                : { ...profile, [k]: next },
            );
          }}
        />
      </label>
    );
  }
  return (
    <Sheet
      title="Model controls"
      description={
        model
          ? label(model.name) + " · Applies to the next chat request."
          : "Choose a chat model to configure it."
      }
      close={close}
    >
      {model ? (
        <form
          key={reset}
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid(profile)) return;
            try {
              localStorage.setItem(
                "inference." + model.id,
                JSON.stringify(profile),
              );
              close();
            } catch {
              fail("Could not save your settings. Check local storage.");
            }
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">
              Context size
              <select
                className={LABELED_FIELD}
                value={runtime.context}
                onChange={(e) =>
                  set({
                    ...profile,
                    runtime: { ...runtime, context: Number(e.target.value) },
                  })
                }
              >
                {contexts.map((n) => (
                  <option key={n} value={n}>
                    {n.toLocaleString()} tokens
                  </option>
                ))}
              </select>
            </label>
            {field("max_tokens")}
          </div>
          <p className="text-caption text-muted">
            {ram ? ram + " GB RAM · " : ""}Larger contexts use more memory. Stay
            within the model’s supported length.{" "}
            {runtime.context > 4096 && ram && ram <= 8
              ? "Try 4,096 first on this device."
              : ""}
          </p>
          {profile.max_tokens > runtime.context - 512 && (
            <p role="alert" className="text-sm text-danger">
              Leave at least 512 tokens for the prompt.
            </p>
          )}
          <details>
            <summary className="cursor-pointer text-sm text-ember">
              Sampling and performance
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {(Object.keys(ranges) as Numeric[])
                .filter((k) => k !== "max_tokens")
                .map(field)}
            </div>
            <p className="mt-3 text-caption text-muted">
              Lower temperature for more consistent replies. Vision and Library
              use zero temperature. Set GPU layers to zero for CPU only.
              Context, thread, GPU and sleep changes reload the model.
            </p>
          </details>
          <label className="block text-sm">
            Model instructions
            <textarea
              className={LABELED_FIELD}
              value={profile.instructions}
              maxLength={2000}
              placeholder="Optional instructions for every chat with this model"
              onChange={(e) =>
                set({ ...profile, instructions: e.target.value })
              }
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              className={BUTTON + " min-h-control text-muted"}
              onClick={() => {
                set(defaults);
                clear(reset + 1);
                fail("");
              }}
            >
              Restore defaults
            </button>
            <button className={ACTION} disabled={!valid(profile)}>
              Save settings
            </button>
          </div>
        </form>
      ) : (
        <button className={ACTION} onClick={manage}>
          Model library
        </button>
      )}
    </Sheet>
  );
}
