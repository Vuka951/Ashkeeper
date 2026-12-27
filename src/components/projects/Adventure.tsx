import {
  branchStory,
  storyEvidence,
  recordTurn,
  reachable,
  previousPlace,
} from "../../lib/utils/story";
import Hearth from "../shared/Hearth";
import { invoke } from "@tauri-apps/api/core";
import {
  collectAdventureMedia,
  playerArtwork,
  type ProjectMedia,
} from "../../lib/utils/adventureMedia";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRecord } from "../../lib/queries/work";
import { stop } from "../../lib/queries/desktop";
import { infer } from "../../lib/queries/intelligence";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { exportFile } from "../../lib/utils/export";
import { diceEvent, useAdventureSound } from "./useAdventureSound";
import {
  playerPage,
  playerSession,
  playerWorld,
  gmRecords,
  type AdventureSlot as Slot,
  type Place,
} from "../../lib/utils/portableAdventure";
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
  const rollFits =
    action.trimEnd().length + (" [d" + die + " rolled " + die + "]").length <=
    600;
  const slot = slots.value[index] ?? slots.value[0];
  const place = entries.find((e) => e.id === slot.place) ?? current;
  const audio = useAdventureSound(
    place,
    library.audio,
    JSON.stringify([scope, index]),
  );
  const exits = reachable(place);
  const cast = entries.filter((e) => e.id === slot.hero || exits.has(e.id));
  const previous = useMemo(
    () => previousPlace(slot.log, place.id),
    [slot.log, place.id],
  );
  const back = entries.find((e) => e.id === previous);
  function visit(destination: Place, returning = false) {
    edit({
      place: destination.id,
      log: recordTurn(
        slot,
        place.id,
        (returning ? "Return to " : "Travel to ") + destination.name,
        destination.description,
        { to: destination.id, returning },
      ),
    });
    move(destination.id);
  }
  function edit(change: Partial<Slot>) {
    slots.set((items) =>
      items.map((v, i) => (i === index ? { ...v, ...change } : v)),
    );
  }
  function branch(count: number) {
    const copy = branchStory(slot, count, place.id);
    pick(slots.value.length);
    slots.set([...slots.value, copy]);
    type("");
  }
  const discarded = useRef(false);
  const cancel = useMutation({
    mutationFn: stop,
  });
  useEffect(
    () => () => {
      discarded.current = true;
    },
    [scope],
  );
  const play = useMutation({
    mutationFn: async (cmd: string) => {
      if (["pack", "media", "world", "private"].includes(cmd)) {
        const full = cmd === "world" || cmd === "private";
        const { zipSync, strToU8 } = await import("fflate");
        const seen = new Set(
          full
            ? entries.map((e) => e.id)
            : [slot.hero, place.id, ...slot.log.map((t) => t.scene)],
        );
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
          cmd !== "pack"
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
        const scenes = playerWorld(entries, seen, media?.links ?? []);
        const session = playerSession({ ...slot, place: place.id });
        const files: Record<string, Uint8Array> = {
          ...media?.files,
          "index.html": strToU8(playerPage(session, scenes)),
          "README.txt": strToU8(
            [
              "Extract this folder and open index.html in your browser. The player runs offline.",
              "Explore linked scenes, talk to characters, collect items, check quests and roll dice. The local narrator requires Ashkeeper.",
              "Save checkpoints beside index.html and reopen them to continue. Keep the art and audio folders in place.",
              "The journal can include spoilers and private information. Review before sharing.",
              cmd === "private"
                ? "Private archive. Keep PRIVATE-GM.json confidential."
                : "",
            ].join("\n\n"),
          ),
          "journal.md": strToU8(text + (mediaIndex ? "\n\n" + mediaIndex : "")),
          "session.json": strToU8(
            JSON.stringify(
              { version: 3, slot: session, names, scenes, media: media?.links },
              null,
              2,
            ),
          ),
        };
        if (cmd === "private")
          files["PRIVATE-GM.json"] = strToU8(
            JSON.stringify(gmRecords(entries), null, 2),
          );
        if (
          Object.values(files).reduce((sum, f) => sum + f.byteLength, 0) >
          73_000_000
        )
          throw Error(
            "Adventure exceeds 73 MB. Export the session without media.",
          );
        const saved = await exportFile(
          "zip",
          new Blob([zipSync(files, { level: 0 }).buffer as ArrayBuffer]),
          cmd === "private",
        );
        const omitted = media?.links.filter((link) => link.omitted).length ?? 0;
        const label =
          cmd === "private"
            ? "Private GM archive saved · unencrypted"
            : "Adventure saved";
        return saved
          ? omitted
            ? label +
              " · " +
              omitted +
              " unavailable media links listed in the journal."
            : label + "."
          : "";
      }
      if (cmd === "export")
        return exportFile(
          "md",
          "# " +
            slot.name +
            "\n\n" +
            slot.recap +
            "\n\n" +
            slot.log.map((t) => t.action + "\n" + t.reply).join("\n\n"),
        );
      discarded.current = false;
      cancel.reset();
      const data = storyEvidence(
        slot,
        place,
        cast,
        cmd === "recap" ? "" : action,
      );
      const answer = await infer(
        model!,
        cmd === "recap"
          ? "Write a short session recap listing decisions, consequences and open quests."
          : "Narrate one turn of this interactive story in under 150 words. Respect the player character, inventory, previous visits and nearby characters. Resolve the current action and offer two choices. Leave decisions to the player.",
        data,
      ).catch((error) => {
        if (!discarded.current) throw error;
        return "";
      });
      if (discarded.current)
        return "Narration stopped. Your journal is unchanged.";
      if (cmd === "recap") edit({ recap: answer });
      else {
        audio.react("turn");
        edit({
          log: recordTurn(slot, place.id, action, answer),
          place: place.id,
        });
        type("");
      }
    },
  });
  return (
    <details
      className="space-y-3"
      onToggle={(e) => {
        if (e.currentTarget === e.target && !e.currentTarget.open) audio.stop();
      }}
    >
      <summary className="text-ember cursor-pointer">
        Play a story · {slot.log.length} turns
      </summary>
      {(audio.available || audio.playing) && (
        <div className="flex items-center flex-wrap gap-3 text-sm text-ember">
          {audio.playing ? (
            <>
              <button
                className={BUTTON + " min-h-control"}
                title="Silence the soundtrack without stopping the scene"
                aria-pressed={audio.muted}
                onClick={audio.mute}
              >
                {audio.muted ? "Unmute" : "Mute"}
              </button>
              <button
                className={BUTTON + " min-h-control"}
                title="Stop scene music, ambience and cues"
                onClick={audio.stop}
              >
                Stop soundtrack
              </button>
            </>
          ) : (
            <button
              className={BUTTON + " min-h-control"}
              title="Use this scene’s music and ambience. Rolls and turns trigger cues and change the mix."
              disabled={!slots.ready}
              onClick={audio.start}
            >
              Play soundtrack
            </button>
          )}
          {audio.playing && !audio.available && (
            <span className="text-muted">No linked sound in this scene</span>
          )}
          {audio.playing &&
            audio.available &&
            !place.music &&
            !place.ambience && (
              <span className="text-muted">Cues on rolls and turns</span>
            )}
        </div>
      )}
      {audio.error && <p role="alert">{audio.error}</p>}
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
              audio.stop();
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
        <div className="flex flex-wrap gap-2">
          {back && (
            <button
              className={BUTTON + " min-h-control"}
              onClick={() => visit(back, true)}
            >
              Return to {back.name}
            </button>
          )}
          {cast
            .filter(
              (e) =>
                e.id !== back?.id &&
                exits.has(e.id) &&
                ["Scene", "Location", "Map"].includes(e.type),
            )
            .map((e) => (
              <button
                key={e.id}
                className={BUTTON + " min-h-control text-ember"}
                title="Travel along a link or a revealed map pin"
                onClick={() => visit(e)}
              >
                Visit {e.name}
              </button>
            ))}
        </div>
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
            <button
              className={BUTTON + " min-h-control"}
              title={
                t.before
                  ? "Restore the character, inventory, quests, rules and recap from this turn"
                  : "Older turn. Keep the current character, inventory, quests and rules."
              }
              onClick={() => branch(i)}
            >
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
          disabled={!rollFits}
          title={
            rollFits
              ? "Append a roll to this action"
              : "Shorten your action to leave room for a roll"
          }
          onClick={() => {
            const roll = 1 + Math.floor(Math.random() * die);
            audio.react(diceEvent(roll, die));
            type(
              (action.trimEnd() + " [d" + die + " rolled " + roll + "]").trim(),
            );
          }}
        >
          Roll dice
        </button>
        {!rollFits && (
          <p className="text-caption text-muted">
            Shorten the action to leave room for a roll.
          </p>
        )}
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
          title="Save a playable ZIP with this session, journal, visited scenes and character. Extract it and open index.html."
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
            Extract the ZIP and open index.html to play offline. Check the
            journal before sharing. Fog stays covered.
          </p>
          <button
            className={BUTTON + " text-ember min-h-control"}
            title="Save a ZIP with linked session media. Presenter notes stay private."
            onClick={() => play.mutate("media")}
          >
            Save with media
          </button>
          <details>
            <summary className="cursor-pointer text-ember">
              Include unvisited places
            </summary>
            <p className="text-caption text-muted">
              Includes every entry’s description, dialogue, links and media.
              Unvisited areas can reveal spoilers.
            </p>
            <button
              className={BUTTON + " text-ember min-h-control"}
              title="Include all entries with this session"
              onClick={() => play.mutate("world")}
            >
              Save playable world
            </button>
            <details>
              <summary className="cursor-pointer text-muted">
                Private GM copy
              </summary>
              <p className="text-caption text-muted">
                Adds presenter notes, details, fields and hidden pin locations
                in an unencrypted PRIVATE-GM.json. Keep this archive private.
              </p>
              <button
                className={BUTTON + " text-danger min-h-control"}
                onClick={() => play.mutate("private")}
              >
                Include private notes and export
              </button>
            </details>
          </details>
        </details>
        {typeof play.data === "string" && play.data && (
          <p role="status">{play.data}</p>
        )}
        {!model && <p>Install a local chat model to narrate turns.</p>}
        <p>{slot.recap}</p>
      </fieldset>
      {play.isPending && (
        <div role="status" className="flex items-center gap-2 text-sm">
          <Hearth compact activity="write" />
          {play.variables === "turn"
            ? "Writing turn…"
            : play.variables === "recap"
              ? "Writing recap…"
              : play.variables === "export"
                ? "Saving journal…"
                : "Packing adventure…"}
          {(play.variables === "turn" || play.variables === "recap") && (
            <button
              type="button"
              className={BUTTON + " min-h-control text-ember"}
              disabled={cancel.isPending}
              onClick={() => {
                discarded.current = true;
                cancel.mutate();
              }}
            >
              Stop narration
            </button>
          )}
        </div>
      )}
      {cancel.error && <p role="alert">{String(cancel.error)}</p>}
      {(play.error || slots.error) && (
        <p role="alert">{String(play.error || slots.error)}</p>
      )}
    </details>
  );
}
