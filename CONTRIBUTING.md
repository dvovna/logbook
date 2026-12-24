# Contributing

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Reporting a bug

Open an issue with the bug report form. It asks for:
- what you did;
- what you expected and what happened instead;
- the app logs around that time, if you have them.

Remove tokens and personal data first. Security problems go through [SECURITY.md](SECURITY.md), not issues.

## Making a change

1. Set up the local environment as described in the README under "Development". The integration tests need the local Supabase stack (`pnpm supabase start`).
2. Branch from `development` and keep the change focused.
3. Add or update tests:
   - unit tests (`*.spec.ts`) sit next to the code;
   - integration tests are in `test/integration`. Use them for anything a user does in Slack.
4. When people would notice the change (a screen, a button, a rule, a message, a setting), update its page in the documentation, `docs-site/src/content/docs`. [docs-site/README.md](docs-site/README.md) says where a page goes and how to write it.
5. Before opening the pull request, make sure these pass:
   ```bash
   npx tsc --noEmit
   pnpm test
   pnpm test:int
   npx eslint src test
   ```
   The codebase is lint-clean and CI fails on any lint error. ESLint also reports code that Prettier would format differently; `pnpm lint` or `pnpm format` fixes that.
6. Open the pull request against `development`, and say what the change does and how you checked it.

## Conventions

- Imports use the path aliases (`@modules/<module>/...`, `@common/...`). Relative `../` imports are a lint error.
- Interfaces start with `I`. Class members have an explicit `public`, `private` or `protected`.
- A schema change is a new migration in `supabase/migrations` (`pnpm supabase migration new <name>`). Never edit an applied migration, and regenerate `src/common/types/database.types.ts` after the change.
- Slack waits only 3 seconds for an answer to an interaction. Slow work runs after the answer, through `runInBackground`, or as a job (`JobsService`) when it must survive a restart and be retried.
- The Slack UI in `src/slack` uses the domain modules, never the other way round; a lint rule enforces it.

[CLAUDE.md](CLAUDE.md) explains the architecture and the patterns the code follows: Slack handler dispatch, App Home tabs, the approval workflow.

## Contributor License Agreement

Before your first pull request is merged, you sign the [Contributor License Agreement](CLA.md) once: until then the **CLA** check of the pull request fails. Read the agreement and comment on the pull request with exactly `I have read the CLA Document and I hereby sign the CLA`; the check then runs again. You keep the copyright in your work. The agreement lets the maintainer distribute it under the project's license (AGPL-3.0-or-later) and under other licenses, for example in a hosted edition of Logbook, so the project can be relicensed later without asking every contributor again.

## Releasing

1. In [CHANGELOG.md](CHANGELOG.md), give the new version its section and date, saying what changed for people who self-host and any step an update needs.
2. Set the same version in `package.json` and in the self-hosting docs (`docs-site/src/content/docs/self-hosting/install.md`: the clone tag and the image tag; a row for the release in the table of `update.md`) and, for a new minor line, in the image tags of `deploy/fly.toml` and `deploy/render.yaml`, commit, and push to `development` once CI is green.
3. Tag the commit and push the tag: `git tag v0.1.0 && git push origin v0.1.0`. The Release workflow builds the image for amd64 and arm64, pushes it to `ghcr.io/dvovna/logbook` and publishes the GitHub release with the changelog section.
4. After the first release, make the package public once: the repository's Packages → logbook → Package settings → Change visibility.

