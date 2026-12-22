import { useState } from "react";
import { reply } from "../../lib/queries/desktop";
import { instructions, routingInput, decide } from "../../lib/utils/router";
import { useQuery, useMutation } from "@tanstack/react-query";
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
  const [roles, assign] = useState(() =>
    ["planner", "writer"].filter(
      (k) => localStorage.getItem("role." + k) === model?.id,
    ),
  );
  const benchmark = useMutation({
    mutationFn: async () => {
      if (!model) throw Error("Choose a model.");
      const start = performance.now();
      let correct = 0;
      for (const [request, expected] of [
        ["What makes rainbows?", "chat"],
        ["Open my workspace", "open"],
        ["Draw a portrait of a musician", "image"],
        ["Compose a forest soundtrack without vocals", "music"],
        ["How do I use Studio in Ashkeeper?", "help"],
      ]) {
        let raw = "";
        const result = await reply({
          model: model.id,
          route: true,
          thinking: false,
          settings: readProfile(model.id),
          messages: [
            { role: "system", content: instructions },
            { role: "user", content: routingInput(request, []) },
          ],
          emit: (s) => (raw += s),
        });
        if (!result) throw Error("Test interrupted");
        try {
          const selected = decide(raw, request, []);
          if (
            (selected.kind === "plan"
              ? selected.tasks[0].type
              : selected.kind) === expected
          )
            correct++;
        } catch {
          /* malformed answer is a miss */
        }
      }
      return (
        correct +
        "/5 tool choices · " +
        ((performance.now() - start) / 1000).toFixed(1) +
        " s"
      );
    },
  });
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
          <details className="text-sm space-y-2">
            <summary className="cursor-pointer">
              Tool selection and creative writing
            </summary>
            {ram && (
              <p>
                {ram <= 8
                  ? "Try a 2B quantized model and 4K context first."
                  : "Try a 4B quantized model first and compare local speeds."}{" "}
                Using one model for both jobs avoids loading another model
                between steps.
              </p>
            )}
            {["planner", "writer"].map((k) => (
              <button
                type="button"
                className={BUTTON + " block"}
                key={k}
                aria-pressed={roles.includes(k)}
                onClick={() => {
                  roles.includes(k)
                    ? localStorage.removeItem("role." + k)
                    : localStorage.setItem("role." + k, model.id);
                  assign(
                    roles.includes(k)
                      ? roles.filter((x) => x !== k)
                      : [...roles, k],
                  );
                }}
              >
                {roles.includes(k) ? "Clear" : "Use this model as"}{" "}
                {k === "planner" ? "tool planner" : "creative plan writer"}
              </button>
            ))}
            <button
              type="button"
              className={BUTTON}
              disabled={benchmark.isPending}
              onClick={() => benchmark.mutate()}
            >
              {benchmark.isPending
                ? "Testing…"
                : "Test five tool choices locally"}
            </button>
            <p role="status">
              {benchmark.error ? String(benchmark.error) : benchmark.data}
            </p>
          </details>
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
