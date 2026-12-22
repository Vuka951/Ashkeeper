import { useEditableRecord } from "./EditHistory";
import { dateName, family, initialCalendar } from "../../lib/utils/world";
import {
  BUTTON,
  LABELED_FIELD,
  ROW,
  CHECKBOX,
} from "../../lib/constants/styles";
import type { Entry } from "./World";
export default function Chronicle({
  scope,
  entries,
  current,
  update,
  move,
}: {
  scope: string;
  entries: Entry[];
  current: Entry;
  update: (p: Partial<Entry>) => void;
  move: (id: string) => void;
}) {
  const calendar = useEditableRecord(scope, "calendar", initialCalendar),
    c = calendar.value,
    date = dateName(c),
    children = family(entries, current.id);
  return (
    <details className="space-y-3">
      <summary className="cursor-pointer text-ember">
        Calendar and relationships
      </summary>
      <fieldset disabled={!calendar.ready} className="space-y-2">
        {calendar.history}
        <label className="block">
          Month names, separated by commas
          <input
            className={LABELED_FIELD}
            maxLength={400}
            value={c.months}
            onChange={(e) =>
              calendar.set({ ...c, months: e.target.value }, "months")
            }
          />
        </label>
        <label className="block">
          Days per month
          <input
            type="number"
            className={LABELED_FIELD}
            min={1}
            max={365}
            value={c.days || ""}
            onChange={(e) =>
              calendar.set({ ...c, days: Number(e.target.value) })
            }
          />
        </label>
        <p>{date || "Enter valid months and days."}</p>
        <div className="flex flex-wrap gap-4">
          {[-1, 1, 7, 30].map((days) => (
            <button
              key={days}
              className={BUTTON + " min-h-control"}
              disabled={!date || c.day + days < 0}
              onClick={() => calendar.set({ ...c, day: c.day + days })}
            >
              {days > 0 ? "+" : ""}
              {days} days
            </button>
          ))}
        </div>
        <button
          className={ROW}
          disabled={!date}
          onClick={() => update({ date, ordinal: c.day })}
        >
          Date entry today
        </button>
        <label className="block">
          Current state
          <input
            className={LABELED_FIELD}
            value={current.state ?? ""}
            maxLength={250}
            onChange={(e) => update({ state: e.target.value })}
          />
        </label>
        {current.type === "Character" && (
          <>
            <h4>Parents</h4>
            {entries
              .filter(
                (e) =>
                  e.type === "Character" &&
                  e !== current &&
                  !children.some((v) => v.id === e.id),
              )
              .map((e) => (
                <label key={e.id} className="flex items-center gap-2">
                  <input
                    className={CHECKBOX}
                    type="checkbox"
                    checked={current.parents?.includes(e.id) ?? false}
                    onChange={(ev) =>
                      update({
                        parents: ev.target.checked
                          ? [...(current.parents ?? []), e.id]
                          : current.parents?.filter((id) => id !== e.id),
                      })
                    }
                  />
                  {e.name}
                </label>
              ))}
            <h4>Descendants</h4>
            {children.map((v) => (
              <button key={v.id} className={ROW} onClick={() => move(v.id)}>
                {"↳ ".repeat(Math.min(v.depth, 6))}
                {v.name}
              </button>
            ))}
          </>
        )}
        {calendar.error && <p role="alert">{calendar.error}</p>}
      </fieldset>
    </details>
  );
}
