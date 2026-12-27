import {
  importCalendar,
  calendarChoices,
} from "../../lib/utils/calendarImport";
import { taskLimit, type ProjectTask } from "../../lib/utils/projectTasks";
import { useState } from "react";
import {
  LABELED_FIELD,
  BUTTON,
  CHECKBOX,
  ACTION,
} from "../../lib/constants/styles";
import { readCalendar } from "../../lib/utils/calendarPreview";

export default function CalendarPreview({
  items,
  busy,
  submit,
}: {
  items: ProjectTask[];
  busy: boolean;
  submit: (change: (rows: ProjectTask[]) => ProjectTask[]) => void;
}) {
  const [picked, select] = useState<number[]>([]);
  const room = taskLimit - items.length;
  const [reading, setReading] = useState(false);
  const [data, show] = useState<Awaited<ReturnType<typeof readCalendar>>>();
  const [error, report] = useState("");
  const [limit, more] = useState(25);
  async function preview(file: File) {
    setReading(true);
    report("");
    show(undefined);
    more(25);
    select([]);
    try {
      show(await readCalendar(file));
    } catch (error) {
      report(
        error instanceof Error
          ? error.message
          : "Couldn’t preview this calendar.",
      );
    } finally {
      setReading(false);
    }
  }
  const selected = new Set(picked);
  const choices = data ? calendarChoices(items, data.entries, picked) : [];
  return (
    <fieldset className="space-y-3 min-w-0" disabled={busy}>
      <label className="block">
        Preview local calendar (.ics)
        <input
          type="file"
          accept=".ics"
          className={LABELED_FIELD}
          disabled={reading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void preview(file);
          }}
        />
      </label>
      <p className="text-muted">
        Up to 512 KiB and 500 events. Only the title and start date of simple
        all-day events appear. Invitations, recurring events and timed events
        are skipped.
      </p>
      {reading && <p role="status">Reading calendar…</p>}
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <p role="status">
            {data.entries.length} all-day events · {data.skipped} skipped
          </p>
          <p>
            Choose one date per title. Existing tasks stay unchanged.{" "}
            {room - picked.length} spaces left after selection.
          </p>
          <ul className="space-y-1">
            {data.entries.slice(0, limit).map(({ title, due }, i) => (
              <li className="wrap-anywhere" key={i}>
                <label className="flex items-center min-h-control gap-2">
                  <input
                    type="checkbox"
                    className={CHECKBOX}
                    checked={selected.has(i)}
                    disabled={
                      !!choices[i] ||
                      (picked.length >= room && !selected.has(i))
                    }
                    onChange={(event) =>
                      select(
                        event.target.checked
                          ? [...picked, i]
                          : picked.filter((n) => n !== i),
                      )
                    }
                  />
                  <span className="min-w-0 wrap-anywhere">
                    {due} · {title}
                    {choices[i] && " · " + choices[i]}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {limit < data.entries.length && (
            <button
              className={BUTTON + " text-ember min-h-control"}
              onClick={() => more(limit + 25)}
            >
              Show more dates
            </button>
          )}
          <button
            className={ACTION}
            disabled={!picked.length}
            onClick={() =>
              submit((rows) =>
                importCalendar(
                  rows,
                  picked.map((i) => data.entries[i]),
                ),
              )
            }
          >
            Add selected tasks · {picked.length}
          </button>
        </>
      )}
    </fieldset>
  );
}
