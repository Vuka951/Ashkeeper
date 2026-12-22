import { invoke } from "@tauri-apps/api/core";
import {
  collectAdventureMedia,
  playerArtwork,
  type ProjectMedia,
  type LinkedMedia,
} from "../../lib/utils/adventureMedia";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRecord } from "../../lib/queries/work";
import { infer } from "../../lib/queries/intelligence";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { exportFile } from "../../lib/utils/export";
type Turn = { action: string; reply: string; scene: string };
type Slot = {
  name: string;
  hero: string;
  place: string;
  inventory: string;
  quests: string;
  rules: string;
  recap: string;
  log: Turn[];
};
type Place = LinkedMedia & {
  id: string;
  name: string;
  description: string;
  type: string;
  links: string[];
};
function blank(name: string, place: string): Slot {
  return {
    name,
    place,
    hero: "",
    inventory: "",
    quests: "",
    rules: "",
    recap: "",
    log: [],
  };
}
export default function Adventure({
  scope,
  library,
  model,
  entries,
  current,
  move,
}: {
  scope: string;
  library: ProjectMedia;
  model?: string;
  entries: Place[];
  current: Place;
  move: (id: string) => void;
}) {
  const slots = useRecord<Slot[]>(scope, "adventures", [
    blank("First session", current.id),
  ]);
  const [index, pick] = useState(0),
    [action, type] = useState(""),
    [die, sides] = useState(20);
  const slot = slots.value[index] ?? slots.value[0];
  const place = entries.find((e) => e.id === slot.place) ?? current;
  const cast = entries.filter(
    (e) => e.id === slot.hero || place.links.includes(e.id),
  );
  function edit(change: Partial<Slot>) {
    slots.set((items) =>
      items.map((v, i) => (i === index ? { ...v, ...change } : v)),
    );
  }
  function branch(count: number) {
    const copy = {
      ...slot,
      log: slot.log.slice(0, count),
      name: slot.name + " · " + count,
      recap: count === slot.log.length ? slot.recap : "",
      place:
        count === slot.log.length
          ? place.id
          : (slot.log[count]?.scene ?? place.id),
    };
    pick(slots.value.length);
    slots.set([...slots.value, copy]);
    type("");
  }
  const play = useMutation({
    mutationFn: async (cmd: string) => {
      const journal = slot.log
        .map((t) => t.action + "\n" + t.reply)
        .join("\n\n");
      if (cmd === "pack" || cmd === "media") {
        const { zipSync, strToU8 } = await import("fflate");
        const seen = new Set([
          slot.hero,
          place.id,
          ...slot.log.map((t) => t.scene),
        ]);
        // Project records may include private notes or unrelated assets.
        const names = entries
          .filter((e) => seen.has(e.id))
          .map(({ id, name, type }) => ({ id, name, type }));
        const nameOf = (id: string) =>
          names.find((e) => e.id === id)?.name ?? "Unknown";
        const text = [
          "# " + slot.name,
          "## " + place.name,
          slot.hero && "Hero · " + nameOf(slot.hero),
          slot.recap,
          slot.inventory && "## Inventory\n\n" + slot.inventory,
          slot.quests && "## Quests\n\n" + slot.quests,
          slot.rules && "## Rules\n\n" + slot.rules,
          ...slot.log.map((t, i) =>
            [
              "## Turn " + (i + 1) + " · " + nameOf(t.scene),
              t.action,
              t.reply,
            ].join("\n\n"),
          ),
        ]
          .filter(Boolean)
          .join("\n\n");
        const media =
          cmd === "media"
            ? await collectAdventureMedia(entries, seen, library, {
                image: (id) => invoke<string>("canvas_image", { id }),
                audio: (id) => invoke<ArrayBuffer>("studio_audio", { id }),
                prepare: playerArtwork,
              })
            : undefined;
        const mediaIndex = media
          ? [
              "## Session media",
              ...media.links.map(
                (link) =>
                  nameOf(link.entry) +
                  " · " +
                  (link.file
                    ? "[" + link.role + "](" + link.file + ")"
                    : link.role + " · " + link.omitted),
              ),
            ].join("\n\n")
          : "";
        const files = {
          ...media?.files,
          "journal.md": strToU8(text + (mediaIndex ? "\n\n" + mediaIndex : "")),
          "session.json": strToU8(
            JSON.stringify(
              { version: media ? 2 : 1, slot, names, media: media?.links },
              null,
              2,
            ),
          ),
        };
        const saved = await exportFile(
          "zip",
          new Blob([zipSync(files, { level: 0 }).buffer as ArrayBuffer]),
        );
        const omitted = media?.links.filter((link) => link.omitted).length ?? 0;
        return saved
          ? omitted
            ? "Adventure saved · " +
              omitted +
              " unavailable media links listed in the journal."
            : "Adventure saved."
          : "";
      }
      if (cmd === "export")
        return exportFile(
          "md",
          "# " + slot.name + "\n\n" + slot.recap + "\n\n" + journal,
        );
      const data = JSON.stringify({
        previous: slot.recap.slice(-900),
        recent: journal.slice(-3000),
        location: [place.name, place.description.slice(0, 800)],
        party: cast
          .slice(0, 5)
          .map((e) => [e.name, e.description.slice(0, 180)]),
        inventory: slot.inventory,
        quests: slot.quests,
        rules: slot.rules,
        action,
      });
      const answer = await infer(
        model!,
        cmd === "recap"
          ? "Write a short session recap listing decisions, consequences and open quests."
          : "Narrate one turn of this interactive story in under 150 words. Follow the established world and resolve the action, then offer two choices. Leave decisions to the player.",
        data,
      );
      if (cmd === "recap") edit({ recap: answer });
      else {
        edit({
          log: [...slot.log, { action, reply: answer, scene: place.id }],
          place: place.id,
        });
        type("");
      }
    },
  });
  return (
    <details className="space-y-3">
      <summary className="text-ember cursor-pointer">
        Play a story · {slot.log.length} turns
      </summary>
      <fieldset disabled={!slots.ready || play.isPending} className="space-y-3">
        <label className="block">
          Save slot
          <select
            className={LABELED_FIELD}
            value={index}
            onChange={(e) => {
              pick(+e.target.value);
              type("");
            }}
          >
            {slots.value.map((s, i) => (
              <option value={i} key={i}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className={BUTTON}
          onClick={() => {
            pick(slots.value.length);
            slots.set([
              ...slots.value,
              blank("Session " + (slots.value.length + 1), current.id),
            ]);
            type("");
          }}
        >
          New session
        </button>
        <button className={BUTTON} onClick={() => branch(slot.log.length)}>
          Save checkpoint
        </button>
        <button
          className={BUTTON}
          disabled={slots.value.length < 2}
          onClick={() => {
            if (confirm("Delete this session?")) {
              slots.set(slots.value.filter((_, i) => i !== index));
              pick(0);
              type("");
            }
          }}
        >
          Delete slot
        </button>
        <label className="block">
          Session name
          <input
            className={LABELED_FIELD}
            value={slot.name}
            onChange={(e) => edit({ name: e.target.value })}
          />
        </label>
        <label className="block">
          Player character
          <select
            className={LABELED_FIELD}
            value={slot.hero}
            onChange={(e) => edit({ hero: e.target.value })}
          >
            <option value="">Traveller</option>
            {entries
              .filter((e) => e.type === "Character")
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
          </select>
        </label>
        <label className="block">
          Starting scene or location
          <select
            className={LABELED_FIELD}
            value={place.id}
            onChange={(e) => {
              edit({ place: e.target.value });
              move(e.target.value);
            }}
          >
            {entries.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
        <p>{place.description}</p>
        {(["inventory", "quests", "rules"] as const).map((field) => (
          <label key={field} className="block capitalize">
            {field}
            <textarea
              className={LABELED_FIELD}
              maxLength={400}
              value={slot[field]}
              onChange={(e) => edit({ [field]: e.target.value })}
            />
          </label>
        ))}
        {slot.log.map((t, i) => (
          <details key={i} open={i === slot.log.length - 1}>
            <summary>
              {i + 1} · {t.action}
            </summary>
            <p className="whitespace-pre-wrap">{t.reply}</p>
            <button className={BUTTON} onClick={() => branch(i)}>
              Branch before this turn
            </button>
          </details>
        ))}
        <label className="block">
          What do you do?
          <textarea
            className={LABELED_FIELD}
            maxLength={600}
            value={action}
            onChange={(e) => type(e.target.value)}
          />
        </label>
        <label className="block">
          Dice
          <select
            className={LABELED_FIELD}
            value={die}
            onChange={(e) => sides(+e.target.value)}
          >
            {[4, 6, 8, 10, 12, 20, 100].map((n) => (
              <option key={n} value={n}>
                d{n}
              </option>
            ))}
          </select>
        </label>
        <button
          className={BUTTON}
          onClick={() =>
            type(
              (
                action +
                " [d" +
                die +
                " rolled " +
                (1 + Math.floor(Math.random() * die)) +
                "]"
              )
                .trim()
                .slice(0, 600),
            )
          }
        >
          Roll dice
        </button>
        <button
          className={ACTION}
          disabled={!model || !action.trim()}
          onClick={() => play.mutate("turn")}
        >
          Take turn
        </button>
        <button
          className={BUTTON}
          disabled={!model || !slot.log.length}
          onClick={() => play.mutate("recap")}
        >
          Session recap
        </button>
        <button className={BUTTON} onClick={() => play.mutate("export")}>
          Export journal
        </button>
        <button
          className={BUTTON}
          title="Save this slot, full journal, rules, inventory and quests as a ZIP"
          onClick={() => play.mutate("pack")}
        >
          Export adventure
        </button>
        <details>
          <summary
            className="text-ember cursor-pointer"
            title="Include artwork and recordings from this session"
          >
            Adventure with media
          </summary>
          <p className="text-caption text-muted">
            Includes the hero and visited scenes’ artwork, music and cues. Fog
            stays covered. Review the journal before sharing.
          </p>
          <button
            className={BUTTON + " text-ember min-h-control"}
            title="Save a ZIP with linked session media. Presenter notes stay private."
            onClick={() => play.mutate("media")}
          >
            Save with media
          </button>
        </details>
        {typeof play.data === "string" && play.data && (
          <p role="status">{play.data}</p>
        )}
        {!model && <p>Install a local chat model to narrate turns.</p>}
        <p>{slot.recap}</p>
      </fieldset>
      {play.isPending && <p role="status">Preparing session…</p>}
      {(play.error || slots.error) && (
        <p role="alert">{String(play.error || slots.error)}</p>
      )}
    </details>
  );
}
