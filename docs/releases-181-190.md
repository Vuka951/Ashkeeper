# From a conversation to a project checklist

Choose a project and ask the Keeper for a numbered checklist. Review the reply, keep the steps you want, then open **Workspace → Project tasks**. The checklist runs locally without a model. Tasks never run themselves.

## 0.181.0 · Project tasks

Type a short title in **New task** and press Enter. Check a task to complete it or clear the check to reopen it. Search project filters the titles. Each project holds up to 500 tasks, with up to 240 characters per title. A matching open task prevents duplicate additions.

## 0.182.0 · Capture from chat

Choose **Save project tasks** under a project reply. Expand **More reply actions** first in compact chat. Select the items to keep and choose **Save selected tasks**. The reviewer looks at the first 32,000 characters for up to 24 short bulleted or numbered steps. It skips marked completions and fenced examples. Review all suggestions before saving. Temporary conversations and tool results have no capture button.

## 0.183.0 · Due dates

Choose **Edit** beside a task or click its existing date. Enter a date in YYYY-MM-DD format or use **Today**, **Tomorrow** or **In one week**. Clear the date to leave the timing open. Save when ready. Dates follow the computer’s local calendar.

## 0.184.0 · Agenda

**Due now** includes late tasks and today’s work. **Next 7 days** starts tomorrow. Search and view filters combine. Dates refresh at local midnight and on focus while the list is open. The first 40 matches appear immediately. Choose **Show more tasks** to reveal the rest.

## 0.185.0 · Names and source links

Rename tasks in the editor. During capture, **Keep a link to this conversation** adds an optional way back to the source chat. The link opens only when the conversation is available in this project. Clearing the link leaves the task intact. Deleting the conversation leaves its saved tasks in place.

## 0.186.0 · Prerequisites

Set **Wait for task** in the editor. Each step can depend on one other step. Finish that prerequisite before completing the dependent task. Remove a dependency before deleting its target. Reopen completed follow-ups before reopening their prerequisite.

## 0.187.0 · Focus

Check **Prioritise this task** and open **Focus**. This view shows work you can start now. A blocked priority or deadline moves its prerequisite up the list. The original dates stay unchanged.

## 0.188.0 · Recovery

**Undo task change** and **Redo task change** retain up to twelve edits while the task list stays open. In **Done**, clear completed tasks matching the current search after confirming the count. Clearing removes their resolved prerequisite links. Undo restores those links.

## 0.189.0 · Plan and share

**Draft plan** adds the first matching tasks to your existing chat draft, up to 12 items and 4,000 characters. Review it before sending. **Save Markdown** writes the complete filtered checklist, including matches beyond the visible page. Both omit conversation links.

## 0.190.0 · Calendar

**Save calendar** writes matching unfinished tasks with dates as all-day events in an .ics file. Import it yourself into the calendar you choose. This is a snapshot. Later changes stay in Ashkeeper. The file contains task titles and dates without invitations or alarms.

## Storage and limits

Tasks live in the local workspace database. A standalone project export does not include them. Use Markdown or calendar export for a separate copy. Exports are readable plain text, so check the search filter and counts before sharing. Only an explicit chat draft handoff puts checklist data into a message. The app does not set system reminders or contact a calendar service.
