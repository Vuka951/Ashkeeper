import { toolCatalogue } from "../../lib/queries/creative";
import { useEffect, useRef, useState } from "react";
import { reply } from "../../lib/queries/desktop";
import { plannerGuide, routingInput, decide } from "../../lib/utils/router";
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

const scenarios = [
  ["What makes rainbows?", "chat"],
  ["Open my workspace", "open"],
  ["Draw a portrait of a musician", "image"],
  ["Compose a forest soundtrack without vocals", "music"],
  ["How do I use Studio in Ashkeeper?", "help"],
  ["Generate a cave corridor with two junctions", "map"],
  ["Make the sound of breaking glass", "sfx"],
  ["Create a song in French with vocals", "song"],
  ["Draw a guitarist and compose a soundtrack", "image + music"],
] as const;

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
  const [scores, report] = useState<
    { request: string; expected: string; actual: string; time: string }[]
  >([]);
  const cancelled = useRef(false);
  useEffect(
    () => () => {
      cancelled.current = true;
    },
    [],
  );
  const benchmark = useMutation({
    mutationFn: async () => {
      if (!model) throw Error("Choose a model.");
      cancelled.current = false;
      report([]);
      const available = await toolCatalogue();
      const { instructions: _user, ...planner } = readProfile(model.id);
      for (const [request, expected] of scenarios) {
        if (cancelled.current) return;
        const start = performance.now();
        let raw = "";
        const result = await reply({
          model: model.id,
          route: true,
          thinking: false,
          settings: planner,
          messages: [
            { role: "system", content: plannerGuide(planner.runtime.context) },
            {
              role: "user",
              content: routingInput(
                request,
                [],
                undefined,
                undefined,
                undefined,
                undefined,
                available,
                planner.runtime.context,
              ),
            },
          ],
          emit: (s) => (raw += s),
        });
        if (!result) throw Error("Test interrupted");
        let actual = "Invalid response";
        try {
          const selected = decide(raw, request, []);
          actual =
            selected.kind === "plan"
              ? selected.tasks.map((t) => t.type).join(" + ")
              : selected.kind;
        } catch {
          /* malformed answer is a miss */
        }
        if (!cancelled.current)
          report((items) => [
            ...items,
            {
              request,
              expected,
              actual,
              time: ((performance.now() - start) / 1000).toFixed(1) + " s",
            },
          ]);
      }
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
              <p className="text-muted">
                {ram <= 8 ? "2B · 4K context" : "4B"} recommended · Share a
                model for faster switching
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
              title="Test local routing speed and accuracy without creating any files"
              onClick={() =>
                benchmark.isPending
                  ? (cancelled.current = true)
                  : benchmark.mutate()
              }
            >
              {benchmark.isPending
                ? "Stop after this test"
                : "Test tool selection"}
            </button>
            <div role="status">
              {benchmark.error ? (
                String(benchmark.error)
              ) : scores.length || benchmark.isPending ? (
                <>
                  <progress
                    className="block w-full accent-ember"
                    aria-label="Tool tests"
                    value={scores.length}
                    max={scenarios.length}
                  />
                  {scores.filter((s) => s.expected === s.actual).length}/
                  {scores.length} correct · {scores.length} of{" "}
                  {scenarios.length} tested
                </>
              ) : null}
            </div>
            {!!scores.length && (
              <ul className="grid gap-1">
                {scores.map(({ request, expected, actual, time }) => (
                  <li
                    key={request}
                    title={request}
                    className="flex items-center justify-between gap-2"
                  >
                    <span
                      className={
                        actual === expected ? "text-ember" : "text-danger"
                      }
                    >
                      {actual === expected ? "✓ " : "× "}
                      {expected}
                      {actual !== expected && " → " + actual}
                    </span>
                    <span className="text-muted">{time}</span>
                  </li>
                ))}
              </ul>
            )}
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
