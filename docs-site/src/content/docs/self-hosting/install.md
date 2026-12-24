---
title: Install
description: Run your own Logbook, from the database and the Slack app to the first install in a workspace.
sidebar:
  order: 1
---

One deployment of Logbook can serve one Slack workspace or many.

:::tip[Let an AI agent do it]
An AI coding agent can take these steps for you from one prompt. See [Install with an AI agent](/logbook/docs/self-hosting/install-with-an-agent/).
:::

## What you need

- The source of the release you run, for its database migrations. With pnpm 10:
  ```bash
  npm install -g pnpm@10
  git clone --branch v0.13.1 https://github.com/dvovna/logbook && cd logbook && pnpm install
  ```
  The steps below run the Supabase CLI pinned in it.
- A Supabase project. The free plan runs the bot, but it keeps no backups, and Supabase pauses it after a week of little activity (see [Operate](/logbook/docs/self-hosting/operate/#health-check)). For a company's real data, take a paid plan or back the database up yourself (see [Backups](/logbook/docs/self-hosting/operate/#backups)).
- A host that runs Docker or Node 26, reachable from Slack over HTTPS.
- Permission to create a Slack app in your workspace.

## 1. Database

Create a Supabase project and apply the migrations:

```bash
pnpm supabase db push --remote "postgresql://postgres.<project-ref>:<db-password>@<pooler-host>:5432/postgres"
```

Take the session pooler connection string from the project's "Connect" dialog. The direct `db.<project-ref>.supabase.co` host is IPv6-only. Logbook connects with the same string (`DATABASE_URL` below).

Supabase is the tested path. Logbook itself connects only to Postgres and uses none of Supabase's other services, but its migrations grant to and revoke from Supabase's `anon` and `authenticated` roles: another Postgres needs those roles before the migrations apply. At startup Logbook checks the migration history that the Supabase CLI keeps; on a database without it, it logs a warning and skips the check.

:::caution[Run the app in the database's region]
Every SQL statement is a round trip to the database, and a click such as saving a week or approving a request sends up to ten of them one after another before the app answers. A round trip takes about a millisecond within a region and about 100 ms between regions. Far from its database, the app spends up to a second of the 3 that Slack waits on the database alone. See [Operate](/logbook/docs/self-hosting/operate/#run-the-app-next-to-its-database).
:::

## 2. Slack app

1. Generate an app configuration token: at https://api.slack.com/apps, under "Your App Configuration Tokens", click **Generate Token** for your workspace and copy the access token. It lasts 12 hours.
2. Create the app from [`slack-app-manifest.yml`](https://github.com/dvovna/logbook/blob/main/slack-app-manifest.yml) for the domain the bot will run on:
   ```bash
   pnpm slack:app create --domain vacations.example.com
   ```
   The command asks for the token without showing it (or reads it from `SLACK_CONFIG_TOKEN`), creates the app through Slack's API, and writes the app's ID, client ID, client secret, signing secret and redirect URI into `.env`, which it starts from `.env.example` when there is none. It prints none of the secrets. The manifest turns on token rotation: bot tokens expire after 12 hours and the app refreshes them, so a token that leaks is soon useless. Slack can't turn rotation off again for an app.
3. To install it into other workspaces too, turn on public distribution in "Manage Distribution", and share `https://<your-domain>/api/slack/install` as the install link (see step 5).

By hand instead of step 2: replace `APP_DOMAIN` in the manifest with your domain (`sed 's/APP_DOMAIN/vacations.example.com/g' slack-app-manifest.yml`), create the app from the result at https://api.slack.com/apps ("Create New App" → "From a manifest"), and copy its values into `.env` in the next step.

Without public distribution, only your own workspace can install the app, which is what a single company wants. With it, any Slack workspace that has the link can install the app on your server, unless you list the allowed ones in `ALLOWED_SLACK_TEAM_IDS`.

## 3. Configuration

Fill in `.env`. `pnpm slack:app create` made it in step 2, with the Slack values in place; if you created the app by hand, copy [`.env.example`](https://github.com/dvovna/logbook/blob/main/.env.example) to `.env` first.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | The session pooler connection string from step 1 (port 5432, not 6543). |
| `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET` | Slack app → Basic Information |
| `SLACK_SIGN_IN_SECRET` | Slack app → Basic Information → Signing Secret |
| `SLACK_REDIRECT_URI` | `https://<your-domain>/api/slack/oauth/redirect` |
| `SLACK_TOKEN_ENCRYPTION_KEY` | 32 random bytes, base64. Keep it with your other secrets: without it the app can't read the bot tokens, and every workspace has to install the app again. |
| `PORT` | The port to listen on: 3000 in `.env.example`, and 3000 when it's unset, except in the Docker image, which sets 10000. |

Make the encryption key with:

```bash
openssl rand -base64 32
```

The optional settings (allowed workspaces, Sentry, pool sizes, data retention, limits) are in [Configuration](/logbook/docs/reference/configuration/).

## 4. Run

The image is on GitHub Container Registry for amd64 and arm64, tagged with each version (`0.13.1`), its minor line (`0.13`) and `latest`:

```bash
docker run -d --name logbook --restart always --stop-timeout 30 --env-file .env -p 3000:3000 ghcr.io/dvovna/logbook:0.13
```

The second port of `-p` is `PORT` from `.env`. With `PORT` left out of `.env`, the container listens on 10000, so map `-p 3000:10000`.

Or with the compose file, which runs the same image (`LOGBOOK_VERSION` picks the tag, `latest` by default):

```bash
docker compose up -d
```

`docker compose up -d --build` builds the image from your checkout instead. Or without Docker:

```bash
pnpm install
pnpm build
pnpm start:prod
```

Then:

1. Put the app behind HTTPS: a reverse proxy, or a platform such as Render or Fly.io. [Where to run it](/logbook/docs/self-hosting/hosting/) has a ready configuration for Docker with HTTPS, Fly.io and Render.
2. Set the platform's shutdown grace period to 30 seconds. The compose file and the `docker run` above already do. See [Operate](/logbook/docs/self-hosting/operate/#restarts-and-deploys).
3. Point the platform's health check at `GET /health`. The Docker image already uses it.
4. In the Slack app settings, open "Event Subscriptions" and click **Retry** next to the Request URL until it says **Verified**. The app was created before Logbook ran, so Slack could not reach the URL then; with it unverified, the install of step 5 ends on a Slack page that says "There's been a glitch".

Then check the whole setup from the source checkout: `pnpm checkup`. It reads `.env` and says what is missing; see [Check an install](/logbook/docs/self-hosting/operate/#check-an-install).

## 5. Install in a workspace

1. Open `https://<your-domain>/api/slack/install` in the browser.
2. Approve the app. The browser ends on a page that says "Logbook is installed", with the next steps and a button that opens Logbook in Slack.

The link starts the OAuth flow with a one-time `state` bound to your browser, so only an installation started there can finish. It works for 10 minutes.

:::caution
Don't use "Install to Workspace" in the app settings, and don't use the sharable URL Slack generates. Both skip the `state`, so the bot refuses them and the workspace is never created. When you distribute the app, give out the `/api/slack/install` link.
:::

What happens next:
- The person who installs the app becomes its admin and gets a welcome message that points to the setup checklist.
- The other members of the workspace are imported a few seconds later, as Members.
- **Home** shows admins and HR a checklist until the workspace is set up. See [Set up your workspace](/logbook/docs/getting-started/set-up-your-workspace/).

Installing again later (for example after an update adds scopes) only replaces the bot token: data and roles stay as they are.

## Turn on the web

People can also see their time off, their hours and who is away [in a browser](/logbook/docs/everyone/on-the-web/). It is off until you turn it on:

1. The Slack app needs the redirect URL `https://<your-domain>/app/sign-in/slack/callback`. A new app made from the manifest has it. For an older one, run `pnpm slack:app update --domain <your-domain>`, or add it under "OAuth & Permissions" → "Redirect URLs". It adds no scope.
2. Set `WEB_ENABLED=true` and restart Logbook.
3. Run `pnpm checkup`: "Logbook on the web" should pass.

The pages are public addresses, but show nothing without signing in with Slack. Know before you turn it on: everyone sees a calendar of their team, with teammates' approved time off as "Away", without its type and without sick leave. Slack has no such screen. Managers, HR and admins see there what they see in Slack.

## Google sign-in

With it people can sign in on the web with their company's Google account, and a company can [leave Slack](/logbook/docs/admins/without-slack/) and keep Logbook. Each workspace turns it on for its own domain, so nothing changes for the others.

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and its OAuth consent screen: audience **External**, scopes `openid` and `email` only. Publish it; these scopes need no review by Google.
2. Create an OAuth client of the type **Web application** with the redirect URI `https://<your-domain>/app/sign-in/google/callback`.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and restart Logbook.
4. For emails to workspaces without Slack, set `SMTP_URL` and `MAIL_FROM`.
5. Run `pnpm checkup`.

`WEB_SIGN_UP=true` also lets companies start on your server without Slack. Leave it off unless you mean to serve strangers.

:::caution
Once a workspace has left Slack, Google is its people's only way in. Don't take the client away again: `pnpm checkup` and the log at the start say when that locks someone out. Logbook deletes no such workspace while Google sign-in is off.
:::

## An app created from an older manifest

`files:write` came after the first installs: Logbook sends files with it (the CSV exports, a receipt's file and a month's receipts). If your Slack app was created from an older manifest:

1. Update the app from the current manifest (`pnpm slack:app update`), or add the scope under "OAuth & Permissions" → "Bot Token Scopes".
2. Install the app again in every workspace through `/api/slack/install`.

Until a workspace does, a CSV comes as a message that asks for it, and so does a receipt file.

The 0.9.0 manifest also asked for `im:history` and the `message.im` event, which later versions don't use. Apply the current manifest to drop them; Logbook ignores the event until you do.

## Next

- [Where to run it](/logbook/docs/self-hosting/hosting/): Docker with HTTPS, Fly.io or Render.
- [Update](/logbook/docs/self-hosting/update/) when a new release comes out.
- [Operate](/logbook/docs/self-hosting/operate/): connections, restarts, health, logs, backups.
