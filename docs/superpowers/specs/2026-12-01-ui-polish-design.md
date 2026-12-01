# UI polish, the rest of #23

Small fixes from the #23 checklist, one commit each on one branch.
`header` blocks stay out (wide and cosmetic), by the user's choice.

## 1. Year filters from the data

All requests, Vacation history and Holidays build their year select from
`MIN_YEAR..MAX_YEAR` (up to 2035): years nobody has anything in.

- All requests and Vacation history: the years of the workspace's requests
  (start and end years, distinct), plus the current year, newest first.
  One query (`select distinct` on the years) beside the screen's reads.
- Holidays: the years of the policy's holidays plus the current and next
  year (importing next year's holidays is common in December).
- A year chosen in the metadata that the list no longer has stays shown
  (it is in the list), so a filter never silently drops.
- `MIN_YEAR`/`MAX_YEAR` stay as the bounds of what a form accepts.

## 2. The time off form shows the balance and the approvers

A context block at the top of the person's own request form:

- the Home balance lines (annual leave, bonus days), the same texts as Home;
- "Goes to: <@m> (Manager approval), then <@h> (HR approval)", worked out by
  the same rules a new request's workflow uses (team rules, who can decide,
  the requester left out, the HR/admin fallback), from a public
  `previewApprovers(user)` that `plan` shares; "Nobody can approve it yet"
  when nobody can. Who is away today isn't taken into account (the dates
  aren't chosen yet).
- Not on HR's "Add Vacation Request" form (it is for someone else).

## 3. `/vacations usage` answers in blocks

The ephemeral answer uses the same balance blocks as Home (the Home view's
annual leave and bonus day builders, moved into a shared view so both use
them), so it says "available now / accrued" under a monthly policy too.

## 4. HR and admins log their own time with the personal form

Log Time on Home and `/log` open the personal form for every role (no
person field; projects: every active one for Admin and HR, as the week form
offers). The admin form (with the person) opens only from Time logs' "➕ Add
Time Entry" and for editing someone else's entry.

## 5. Single-option ⋯ menus

`ListItem` already shows a menu of one option as a button, and the
integration tests' display rules refuse a ⋯ menu with one option. Check the
three screens the checklist names (People for a manager, Holidays, History)
and tick the item; change code only if one isn't covered.

## 6. Typed text in the Messages tab gets a short help

- Subscribe to `message.im`; ask for `im:history` (Slack requires it for
  that event). **Every workspace has to install the app again** to get it;
  until then nothing changes there. `pnpm slack:app update` and the docs'
  update page say so.
- A person's typed message in their DM with Logbook (no `subtype`, not from
  a bot) gets one reply: what Logbook does there and where to go:
  "I don't read messages here. Open the *Home* tab to log time or request
  time off, or use `/log` and `/vacations`. You can also send me receipts
  (photos or PDFs) and, if you're HR or an admin, team and leave files."
- Not a job (a lost help reply costs nothing): `runInBackground`, after the
  event's 200. Slack's retries are dropped by the existing event receipt.
- At most one help reply per person per hour (in memory per process,
  CacheModule), so a conversation doesn't get a reply to every line.
- File shares (`subtype: file_share`) keep going to `file_shared` as now.

## Approaches

- Each item extends what the screen already uses (the year select, the
  Home balance view, the workflow's level planning, the events controller);
  nothing new is stored. The alternative for 2, a second copy of the level
  rules for the form, was dropped: the form must say what the workflow will
  do. For 6, a job was dropped: a help text isn't worth a retry.

## Left to the builder

Names, where the shared balance view lives, test layout. Docs: request
time off (the form), log time, self-hosting update (the new scope),
reference/slash-commands (`/vacations usage`).
