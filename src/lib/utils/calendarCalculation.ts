import { validDay } from "./taskDate";
import type { Answer } from "./calculation";

const day = 86400000;
function midnight(text: string) {
  if (!validDay(text))
    throw Error(
      "Choose a real calendar date from 1000 to 9999 in YYYY-MM-DD format.",
    );
  return Date.parse(text + "T00:00:00Z");
}
export function calendarCalculation(text: string): Answer | undefined {
  const span = text.match(
    /^days from (\d{4}-\d\d-\d\d) to (\d{4}-\d\d-\d\d)$/i,
  );
  if (span) {
    const count = (midnight(span[2]) - midnight(span[1])) / day;
    return {
      value: count + (Math.abs(count) === 1 ? " day" : " days"),
      steps: [span[2] + " minus " + span[1] + ", counting calendar days."],
    };
  }
  const shift = text.match(/^(\d{4}-\d\d-\d\d)\s*([+-])\s*(\d{1,6}) days?$/i);
  if (shift) {
    const result = new Date(
      midnight(shift[1]) + Number(shift[2] + shift[3]) * day,
    )
      .toISOString()
      .slice(0, 10);
    if (!validDay(result))
      throw Error("Result falls outside years 1000 to 9999.");
    return {
      value: result,
      steps: [
        "Count calendar days from " + shift[1] + ". Weekends are included.",
      ],
    };
  }

  const zone = text.match(
    /^(\d{4}-\d\d-\d\d) ([01]\d|2[0-3]):([0-5]\d) UTC (?:to|in) ([a-z0-9_+-]+(?:\/[a-z0-9_+-]+){0,2})$/i,
  );
  if (zone) {
    const instant =
      midnight(zone[1]) + (Number(zone[2]) * 60 + Number(zone[3])) * 60000;
    let clock: Intl.DateTimeFormat;
    try {
      clock = new Intl.DateTimeFormat("en-GB", {
        timeZone: zone[4],
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        timeZoneName: "longOffset",
      });
    } catch {
      throw Error("Choose a supported time zone such as Europe/London.");
    }
    const parts = Object.fromEntries(
      clock.formatToParts(instant).map((p) => [p.type, p.value]),
    );
    const date = parts.year + "-" + parts.month + "-" + parts.day;
    if (!validDay(date)) throw Error("The converted date is out of range.");
    return {
      value:
        date + " " + parts.hour + ":" + parts.minute + " " + parts.timeZoneName,
      steps: [
        "From " +
          zone[1] +
          " " +
          zone[2] +
          ":" +
          zone[3] +
          " UTC to " +
          clock.resolvedOptions().timeZone +
          " using this device’s time zone data.",
      ],
    };
  }
}
