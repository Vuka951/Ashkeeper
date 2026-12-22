import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEditableRecord } from "./EditHistory";
import { infer } from "../../lib/queries/intelligence";
import { modelOptions } from "../../lib/queries/desktop";
import type { Project } from "../../lib/queries/projects";
import { BUTTON, ACTION, LABELED_FIELD } from "../../lib/constants/styles";
type Edge = { from: string; to: string; relation: string };
export default function Graph({ p }: { p: Project }) {
  const graph = useEditableRecord<Edge[]>(p.id, "graph", []),
    edges = graph.value;
  const [from, a] = useState(""),
    [to, b] = useState(""),
    [relation, r] = useState(""),
    [focus, select] = useState("");
  const models = useQuery(modelOptions);
  const model = p.model || models.data?.[0]?.id;
  const sources = [
    p.notes,
    ...(p.workspace?.pages?.map((n) => n.title + "\n" + n.text) ?? []),
  ].join("\n");
  const suggest = useMutation({
    mutationFn: async () => {
      const answer = await infer(
        model!,
        "Identify one relationship from the notes. Return exactly subject | relationship | object, no commentary.",
        sources,
      );
      const [s, v, o] = answer.split("|").map((x) => x.trim().slice(0, 70));
      if (!o || !v || !s)
        throw Error("Could not extract a link. Try more detailed notes.");
      a(s);
      r(v);
      b(o);
    },
  });
  const visible = focus
    ? edges.filter((e) => e.from === focus || e.to === focus)
    : edges;
  const nodes = [...new Set(visible.flatMap((e) => [e.from, e.to]))];
  const point = (name: string) => {
    const angle = (2 * Math.PI * nodes.indexOf(name)) / nodes.length;
    return { x: 310 + 205 * Math.cos(angle), y: 168 + 132 * Math.sin(angle) };
  };
  return (
    <details className="my-4 text-sm">
      <summary className="cursor-pointer text-ember">
        Knowledge graph · {edges.length} links
      </summary>
      {graph.history}
      {nodes.length > 0 && (
        <svg
          viewBox="0 0 620 336"
          className="w-full rounded-xl bg-sidebar my-3"
        >
          {visible.map((e, i) => {
            const u = point(e.from),
              v = point(e.to);
            return (
              <g key={i}>
                <line
                  stroke="var(--color-edge)"
                  x1={u.x}
                  y1={u.y}
                  x2={v.x}
                  y2={v.y}
                />
                <title>{e.relation}</title>
              </g>
            );
          })}
          {nodes.map((n) => {
            const { x, y } = point(n);
            return (
              <g
                key={n}
                className="cursor-pointer"
                onClick={() => select(n === focus ? "" : n)}
              >
                <rect
                  x={x - 76}
                  y={y - 17}
                  width="152"
                  height="34"
                  rx="12"
                  fill="var(--color-raised)"
                  stroke="var(--color-ember)"
                />
                <text x={x} y={y + 4} textAnchor="middle" fill="currentColor">
                  {n.slice(0, 18)}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {focus && (
        <button className={BUTTON} onClick={() => select("")}>
          Show all links
        </button>
      )}
      {visible.map((e, i) => (
        <div className="flex items-center justify-between gap-3" key={i}>
          <button className={BUTTON} onClick={() => select(e.from)}>
            {e.from} → {e.relation} → {e.to}
          </button>
          <button
            className={BUTTON}
            onClick={() => {
              graph.set(edges.filter((x) => x !== e));
              select("");
            }}
          >
            Unlink
          </button>
        </div>
      ))}
      <div className="grid gap-3 grid-cols-3 my-3">
        {(
          [
            ["Subject", from, a],
            ["Relationship", relation, r],
            ["Object", to, b],
          ] as const
        ).map(([k, v, set]) => (
          <label key={k}>
            {k}
            <input
              value={v}
              maxLength={70}
              className={LABELED_FIELD}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        ))}
      </div>
      <div className="flex gap-4">
        <button
          className={ACTION}
          disabled={
            !graph.ready ||
            !from.trim() ||
            !to.trim() ||
            !relation.trim() ||
            from === to
          }
          onClick={() => {
            graph.set([
              ...edges,
              { from: from.trim(), to: to.trim(), relation: relation.trim() },
            ]);
            a("");
            r("");
            b("");
            select("");
          }}
        >
          Add link
        </button>
        <button
          className={BUTTON}
          disabled={!model || !sources.trim() || suggest.isPending}
          onClick={() => suggest.mutate()}
        >
          Suggest from notes
        </button>
      </div>
      {(graph.error || suggest.error) && (
        <p role="alert">{String(graph.error || suggest.error)}</p>
      )}
    </details>
  );
}
