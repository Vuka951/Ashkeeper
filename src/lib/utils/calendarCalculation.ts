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
}
