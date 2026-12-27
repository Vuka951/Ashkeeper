import { useState } from "react";
import { LABELED_FIELD, BUTTON } from "../../lib/constants/styles";
import { readCalendar } from "../../lib/utils/calendarPreview";

export default function CalendarPreview() {
  const [reading, setReading] = useState(false);
  const [data, show] = useState<Awaited<ReturnType<typeof readCalendar>>>();
  const [error, report] = useState("");
  const [limit, more] = useState(25);
  async function preview(file: File) {
    setReading(true);
    report("");
    show(undefined);
    more(25);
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
  return (
    <div className="space-y-3">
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
          <ul className="space-y-1">
            {data.entries.slice(0, limit).map(({ title, due }, i) => (
              <li className="wrap-anywhere" key={i}>
                {due} · {title}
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
        </>
      )}
    </div>
  );
}
