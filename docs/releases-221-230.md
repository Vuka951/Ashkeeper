# Planning a project from chat

In a saved project chat, type one request and press Enter. Ashkeeper opens a local review beside your conversation. Review the project name and any changes before saving. These requests work without a model. Closing an unsaved change keeps the original request in the composer.

## 0.221.0 · Capture

Try `Add a task: Call Pat` or `/task Call Pat`. Edit the title, set a prerequisite if needed and choose **Save task**. A task title is treated as text. It never runs as an instruction.

## 0.222.0 · Suggested dates

Try `/task ! Call Pat tomorrow` or `/task Return books by Friday`. A leading exclamation mark followed by a space suggests priority. Dates use the local day when the reviewer opens. Weekdays mean the next occurrence starting tomorrow. You can also use `in 3 days` or `by 2027-05-01`. Check the suggested title and date before saving.

## 0.223.0 · Agenda

Ask `What’s due today?` or use `/tasks` for all open work. Add `today`, `tomorrow`, `overdue`, `undated` or `done` to narrow the results. The review shows up to 20 matches and names unfinished prerequisites. Open the workspace for the full list.

## 0.224.0 · Next steps

Ask `What should I work on next?` or try `/tasks next`. The answer recommends one ready step and explains which later commitments make it important. Priority comes first, then the earliest deadline, then the number of tasks it unblocks.

## 0.225.0 · Completion

Use `Complete task Call Pat` or `/tasks done Call Pat`. Review the match and confirm. Use `/tasks reopen Call Pat` to reverse completion. Give the full task title. If several completed tasks match, choose one in the workspace.

## 0.226.0 · Rescheduling

Try `Reschedule task Call Pat to Monday` or `/tasks move Call Pat to no date`. Review the current date and the proposed change. Only open tasks can move this way.

## 0.227.0 · Conflicts

Use `/tasks review` to find prerequisites scheduled later than the work that depends on them, including those with no date yet. The review follows dependency chains and lists the first 20 issues by deadline. A proposed move also shows related warnings.

## 0.228.0 · Seven-day plan

Use `/tasks week` to see deadline counts for today and the next six days. Choose which suggested dates to accept. Ashkeeper suggests at most one ready, undated task per day, favouring quieter days and respecting dependent deadlines. This estimate uses task counts. It has no access to calendar availability or task duration.

## 0.229.0 · Calendar preview

Use `/tasks calendar` and choose a local UTF-8 iCalendar 2.0 file ending in `.ics`. The preview accepts up to 512 KiB and 500 events. It reads simple all-day start dates and titles. Timed, repeating, cancelled and meeting events are unsupported. Files containing invitation or update requests are rejected. Descriptions, contact details, links, attachments and alarms are ignored.

## 0.230.0 · Calendar import

Use `/tasks import` to open the same preview. Choose the dates you want, then select **Add selected tasks**. An open task with the same title or a completed task with the same title and date blocks a duplicate. Select only one date per title. Existing tasks keep their dates. Calendar import is a one-time copy with no sync, invitations or reminders.

## Scope and limits

Use `/tasks help` for examples. Requests support a small English vocabulary, one line at a time, up to 512 characters. Use the regular composer without attachments or a pending clarification. The local review stays out of the conversation history. The original request follows normal draft storage. Task changes are separate from chats. Undo in the workspace covers edits made while that list stays open. Calendar files are read only when chosen and only selected titles and dates become tasks.
