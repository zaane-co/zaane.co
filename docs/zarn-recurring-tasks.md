# ZARN recurring tasks

## What is built (Way 1: the next task is made when you finish one)

On a task, **Repeat** can be set to: every day, every weekday, every week, every 2 weeks, every month. An optional **stop repeating after** date ends the series. It is on the new-task form and in the task drawer, and a small repeat icon shows on the board card.

When a repeating task is moved to **Done**, ZARN makes the next one straight away:

- Same project (or client), title, description, type, priority and assignees, plus the same repeat setting.
- It starts back in **To-do**, with the due date (and start date, if there is one) moved forward.
- If the task was finished late, the next due date is the next one that is not already in the past. A weekly task due on the 1st and finished on the 14th gets its next due date on the 15th, not the 8th, so it does not appear already overdue.
- It only happens once per task. Moving a task out of Done and back in does not make a second copy.
- If the next date would fall after the "stop repeating after" date, no new task is made.
- Comments and notes attached to the old task are not copied. People who have been deactivated are not copied either.
- Monthly repeats keep the same day of the month where they can. A task due on the 31st moves to the last day of shorter months and stays on that earlier day after that (31 Jan, then 28 Feb, then 28 Mar).

It is done in the database (migration `202612140001_zarn_recurring_tasks.sql`), so it works the same whether the task is finished from the board, the drawer, or by the ZARN assistant.

### The limit of Way 1

**Nothing is made if the task is never finished.** If "Send weekly report" is left open for three weeks, there is one open task and no new ones. Whether that is a feature or a gap depends on the task:

- Fine for work that should not pile up (a report, a review).
- Not fine for "this must exist every Monday so someone can see it was missed", like a weekly check or a payment run.

## Way 2: create the next task on a timer, even if the last one is not done

A scheduled job runs every day (or hour), finds repeating tasks whose next date has arrived, and creates them, whether or not the earlier one was finished.

### When it is worth adding

- Someone is meant to be held to a fixed rhythm and a missed one should be visible, not silently skipped.
- Tasks for HR, Operations or Finance that must exist on a known day regardless of the last one.
- Overdue tasks should stack up so a manager can see how far behind something is.

### What it would need

1. **A rule per repeating task**, not just a flag on one task. Today the repeat setting sits on the task itself and the next copy is made from it. For a timer we need "this series, next due on this date", kept separately so the timer knows what to make and when. Simplest: add `repeat_next` (the next date to create) to the task that currently carries the series.
2. **A scheduled job** that runs once a day and creates every series whose `repeat_next` is today or earlier, then moves `repeat_next` forward.
3. **A rule for the pile-up.** Decide what happens when the last copy is still open:
   - Create anyway (a missed week stays visible), or
   - Skip until the last one is done (what Way 1 does), or
   - Create anyway but limit to, say, 3 open copies of a series so a forgotten task cannot make 52.
4. **Way 1 and Way 2 must not both create the next copy**, or finishing a task early would make two. Way 2 would take over: finishing a task would no longer create anything, and the timer would be the only thing that makes new ones.

### Where the timer could run

| Option | How it works | Good | Watch out for |
| --- | --- | --- | --- |
| **Vercel cron (already used)** | `vercel.json` already has one daily job, `/api/zarn/care/cron` at 07:00 UTC, for client care reminders. A second path, or the same job doing both, would handle tasks. | No new tool, and the code that creates tasks stays in the app. | Cron limits depend on the Vercel plan (the number of jobs, and how often they may run). Check the plan before adding a second schedule. Adding task creation to the **existing** care job avoids needing another one. 07:00 UTC is 08:00 in Nigeria. |
| **Supabase `pg_cron`** | The database runs a function on a schedule, with no web request. | Does not depend on the Vercel plan at all, and works even if the app is down. | The extension has to be turned on in the Supabase project. The logic lives in SQL, so it is harder to see and test than app code. |

Recommendation if Way 2 is wanted: **add it to the existing daily Vercel job**. It reuses a schedule that already exists, so no plan limit is hit. Fall back to `pg_cron` only if that job cannot be shared.

### Questions to settle before building it

1. Should a missed task stack up (create anyway), or wait for the last one to be finished?
2. If it stacks up, what is the cap on open copies?
3. What time of day should new tasks appear? A daily job gives one time, for example early morning.
4. Should the assignees be told when a new copy is created? Today a copy made on finishing a task is made by the person who finished it. With a timer there is nobody doing it, so a notification would be the only signal.
5. Which Vercel plan is the project on?

### Effort

Small to medium. The creation logic from Way 1 can be reused. The new parts are the separate next date, the scheduled endpoint, the pile-up rule, and a check that the two ways cannot double up.
