# Explore local records

## 0.241.0 · Read a table

Attach one UTF-8 CSV or TSV and choose **Explore table**. The first record supplies headings. Quoted newlines and doubled quotes stay inside a field. Empty lines outside quoted fields are skipped. Data starts at record 2. Pages show up to 20 results. Use up to one million characters, 5,000 data records, 64 columns, 50,000 cells overall and 8,000 characters per cell. All checks work without a model.

## 0.242.0 · Correct a separator

Check the heading row. Change the separator to a comma, tab, semicolon or vertical bar to reparse the attachment and clear the current view.

## 0.243.0 · Search records

Enter part of a value. Search ignores case and treats equivalent Unicode forms alike. Choose a column to limit both search and analysis.

## 0.244.0 · Sort records

Pick ascending or descending order. Numeric sorting applies when every nonblank entry in the results is a plain decimal. Mixed columns use local text ordering. Ties keep their previous order. Blanks come last.

## 0.245.0 · Check totals

The column summary reports distinct nonblank strings, blank fields and the number of plain decimals. The sum and range use exact decimal values with up to 24 whole digits and nine fractional digits. Enter a period as the decimal point. Exponents, thousands separators, currency symbols and other text are excluded. The ≈ symbol marks a mean rounded to nine decimal places.

## 0.246.0 · Inspect issues

**Show values** isolates blank, repeated, numeric or other nonblank fields. Repeated keys include every occurrence among the matching records. Counts ignore surrounding spaces and preserve case, so 0.10 and 0.1 remain distinct keys.

## 0.247.0 · Compare frequencies

**Most frequent values** lists up to eight nonblank values. Each bar compares its count with the entire filtered result, including blanks. Long chart labels are shortened. Read full values in the table.

## 0.248.0 · Filter by range

**Numeric range** includes both endpoints. Leave one endpoint blank for an open range. Setting either bound excludes text and blank values. Clear both bounds to remove the range.

## 0.249.0 · Choose columns

**Apply columns** limits which fields appear in the table, search, summaries and export. Applying a selection clears the other filters. A pending selection hides the save and replace actions.

## 0.250.0 · Keep just the matches

**Save matches as JSON** writes the displayed columns, record numbers and matching values across all pages. Values remain strings. Formulas never run. **Replace attachment with matches** prepares the same JSON for chat. Closing without replacing leaves the original attachment in the composer. Review the attachment before sending. Chat uses excerpts, so use the table summary for totals.
