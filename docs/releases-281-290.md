# Check everyday calculations from chat

## 0.281.0 · Arithmetic

In an idle chat without an attachment, enter `/calc 32 * (7 + 4)`. Calculations read just this draft and work without a language model. Use +, −, ×, ÷, parentheses and decimal numbers. Use explicit multiplication. A fraction followed by ≈ has been rounded to twelve decimal places for display. Keep the expression within 240 characters.

## 0.282.0 · Show the work

Choose **Show calculation steps** to inspect the order of operations. The underlying fractions remain exact between steps.

## 0.283.0 · Percentages

Try `/calc 12.5% of 80`, `/calc 12.5% off 80` or `/calc percent change from 20 to 15`. Percent change requires a positive starting value.

## 0.284.0 · Units

Try `/calc 1.5 h to min`. Supported units are mm, cm, m, km, in, ft, yd, mi for lengths, mg, g, kg, oz, lb for mass, ml and l for volume and ms, s, min, h and days for elapsed time. Each elapsed day counts as 24 hours.

## 0.285.0 · Dates

Try `/calc 2028-02-28 + 1 day` or `/calc days from 2028-02-28 to 2028-03-01`. Use YYYY-MM-DD. Counts include weekends and measure calendar days from the start to the end date.

## 0.286.0 · Meeting times

Enter `/calc 2026-07-14 16:00 UTC to America/New_York` to see the local date, time and offset using the computer’s time zone data. Start from UTC to avoid ambiguity during a repeated hour.

## 0.287.0 · Elapsed time

Try `/calc duration 1:15 + 0:44:59`. Each term is hours and minutes, with optional seconds. Totals can exceed 24 hours.

## 0.288.0 · Direct questions

Try “What is 12.5% of 80?” or “Convert 15 min to s”. Use the explicit slash command for dates, durations and ambiguous requests.

## 0.289.0 · Use an answer

Choose **Replace draft with result** to put the answer in the composer. Review and edit before sending. Escape keeps the original question.

## 0.290.0 · Verify an equation

Try `/calc 0.1 + 0.2 = 0.3`. Both sides accept arithmetic expressions. **Show calculation steps** includes each result. A rounded decimal approximation can differ from an exact fraction.
