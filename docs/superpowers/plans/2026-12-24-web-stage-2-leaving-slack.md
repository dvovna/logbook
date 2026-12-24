# Leaving Slack (Web, Stage 2), Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** A company that removes Logbook from Slack keeps everything and signs in with Google.

**Spec:** `docs/superpowers/specs/2026-12-24-web-beside-slack-design.md`

**Architecture:** `src/accounts` is a domain module: Google domains, who a Google account is, the choice to keep the data, disconnecting, and deleting. `src/web` shows it, `src/slack` hears of it by events. `slack_teams.uninstalled_at` goes on meaning "Slack is not connected"; `keep_without_slack` decides what that means for the data.

## Global Constraints

- Google comes in with the rule that keeps data, never before it.
- Deleting a kept workspace takes the transaction naming it (`logbook.delete_kept_workspace`), or a trigger refuses, whatever version of the app asks.
- `email_verified` and an `hd` that is one of the workspace's domains, at every sign-in and at connecting.
- Nothing is sent to Slack for a disconnected workspace, and nothing retried because of it.
- Commits: short imperative one-liners, no attribution lines.

## Review Focus

- Someone deactivated, then active again: an old browser doesn't come back to life.
- Two admins at once: one turns off the last domain, the other chooses "keep".
- An uninstall with no retention (0 days) of a workspace that keeps its data.
- A Google account whose email now belongs to someone else in Logbook.
- An older version of the app on the new database.

### Task 1: Data that stays
Migration (`user_identities`, `google_domains`, `keep_without_slack`, `web_seen_at`, the trigger); retention, uninstall, sessions and receipt retention follow the choice; the 12 months; Slack calls for a disconnected workspace end a job without a retry; the last admin is never deactivated by Slack.
- [ ] Tests: `test/integration/leaving-slack.int-spec.ts`; unit specs of retention and uninstall.

### Task 2: Google
`GoogleOauthClient` (faked in tests), `GoogleAccountsService` (who an account is, connecting), the sign-in button, the choice between workspaces, "Connect Google" on Account, checkup and variables.
- [ ] Tests: `test/integration/web-google.int-spec.ts`.

### Task 3: Settings, People, commands
`/app/settings` (domains, keep or delete, disconnect, delete everything), DMs to every admin and the line on Home, `/app/people`, `pnpm workspace make-admin|delete`.
- [ ] Tests: `test/integration/web-settings.int-spec.ts`, `web-people.int-spec.ts`, `workspace-command.int-spec.ts`.

### Task 4: Docs and texts, a look in the browser, review
Drafts of the terms and the DPA stay marked for the owner's approval.
