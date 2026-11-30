# Monthly leave accrual (#10)

## Why

A vacation policy gives its whole yearly allowance on the first day of the
vacation year. Some companies accrue leave monthly instead (e.g. 2 days a
month), and a person may only take what they have accrued. Logbook should
offer that as an option of the policy, and balances and the checks of a
request should use what is accrued.

## Goals

- A policy chooses how its annual leave is given: at the start of the year
  (today's behaviour, the default) or monthly.
- A monthly policy accrues 1/12 of its calendar days and of its working days
  at the start of each month of the vacation year.
- A request is checked against what is accrued by its first day (the user's
  choice), so leave can be planned ahead.
- Home shows what is accrued so far.

## Non-goals

- Accrual of bonus days: a monthly policy still gives them whole at the
  start of the year.
- A separate "days per month" field: 2 a month is 24 a year, monthly.
- Accrual history, a ledger, a monthly job.
- Accrual from the day someone started inside a vacation year without a
  contract start date (Logbook doesn't know it; `created_at` is the install
  day for most people).

## Anti-goals

- Changing anything for a policy that stays "at the start of the year":
  existing balances, checks and texts stay exactly as they are.
- Making an approved request invalid behind anyone's back: a change of the
  policy to monthly doesn't touch existing requests; only new requests and
  edits are checked.

## Constraints

- Balances are counted from the requests on every read, never stored
  (`VacationsUsageService`, `leave-balance.utils.ts`); accrual follows that.
- The vacation year runs from the contract start anniversary, else the
  calendar year (`vacation-period.utils.ts`).
- Requests are whole days; allowances become fractions (20 / 12 = 1.67).
- A migration on a database already in production (Fly): an additive column
  with a default only.
- Domain code doesn't import `src/slack`; labels come from `labels.ts`.
- A form label is the docs' label (`admins/policies-and-holidays.md`).

## Approaches

- **Chosen: worked out on every read.** A column
  `vacation_policies.accrual` (`'yearly' | 'monthly'`, default `'yearly'`).
  The allowance of a year becomes a function of a day: `allowanceOf(policy,
  on)`; for a monthly policy it is the yearly allowance × the months of the
  vacation year begun by `on` / 12 (all 12 for a day after the year).
  Everything else (carryover, the file balance's correction, limits) is
  computed as now.
- *A monthly job that writes accruals to a table:* a timer, a claim, and a
  stored number that goes wrong when the policy, the contract start or a
  team changes. The project left stored balances for that reason. Dropped.
- *A "days per month" field:* duplicates the yearly number. Dropped.

## How it behaves

- **Accrued by a day** `d` of a vacation year starting `s`: months begun =
  whole months from `s` to `d` + 1 (the month `d` is in counts), at most 12.
  Accrued = yearly × months / 12, exact (no rounding in the arithmetic).
- **Carryover** into a year is unchanged: by the end of a year everything is
  accrued, so what is left at its end is the same as today. The carryover
  and a file balance's correction count in full from the year's first day.
- **The check of a request (choice A):** in each vacation year it touches,
  for every request of that year that takes from the balance, the new one
  included, ordered by first day: accrued by its first day + carryover +
  correction ≥ everything taken in that year up to and including it. A new
  or edited request is refused when this fails for it or for a request
  after it (adding a March vacation must not leave an approved July one
  without its days). The yearly total check stays. Calendar and working
  days are checked apart, as now.
- **The refusal** says what is accrued by the day, e.g. "Not enough working
  days accrued by 2 Mar 2027. Requested: 10, accrued by then: 6.7." (and,
  when a later request is what fails, names that request's dates). Exact
  wording is the builder's, in the style of the current message.
- **Home** (a monthly policy only): the annual leave line shows what is
  available now and what is accrued so far, e.g. "Annual leave: *5.7
  available now* / 8 of 24 accrued", where available now = accrued by today
  + carryover + correction − all leave taken or planned in the year (shown
  as 0 when below). Numbers with one decimal, a whole number without one.
  A yearly policy's line stays as it is.
- **The policy form** gets a field "Annual leave is given" with "At the
  start of the year" and "Monthly"; the Policies list says "monthly" on
  such a policy.
- **A leave balances file under a monthly policy (the user's choice):** a
  unit's "left on D" is what was accrued and not yet taken on D. Its
  correction is measured against what Logbook counts accrued by D
  (accrued(D) + carryover − taken before D), not against the whole year;
  the months after D accrue on top. For a unit the file gave, a request
  takes from it only its days from D on, as now (`firstDayIn`), and the
  per-request check of that unit starts at D: what is available on a day
  d ≥ D is the file's left + accrued(d) − accrued(D) − taken from D up to
  and including the request. Days before D are checked as before the file,
  against accrual from the year's start. A yearly policy reads the file as
  today. This changes `correctionIn` and `countedOn` (the "counted" figures
  of the balances preview) for monthly policies only.
- **Other screens (builder check; my call):** every balance shown as
  "available" for a monthly policy (`/vacations usage`, People → usage, the
  history tab, the leave history preview's balance changes) is available
  now: accrued by today. The approver's DM shows the balance after the
  request as of its first day, since that is what the approver decides.
- **A later request already short (builder check; my call):** after a
  policy turns monthly, a file comes in or a policy's days go down, an
  approved later request may already fail the accrual check. A new or
  edited request is refused only when it makes a later request fail that
  passed without it, or makes that request's shortfall bigger; otherwise
  one old request would block every new one.

## Left to the builder

The exact names, where the per-request check lives (in
`VacationRequestsValidationService.checkDaysRequested` with the usage of the
year, or a pure function in `leave-balance.utils.ts`), the wording of
messages within the style above, the order of the form's fields, the
docs. Tests: unit tests of the allowance by day and of the check with a
later request, an integration test of a refused and an allowed request
under a monthly policy, the migration and `pnpm db:types`.
