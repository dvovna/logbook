import { planCommand } from 'src/commands/plan/plan.command';
import { SlackTeamsRepository } from '@modules/slack-teams/slack-teams.repository';

// Manual workspace plan admin (#163), built like slack:app:
//   pnpm plan:set T0123ABCD pro --until 2027-01-31
//   pnpm plan:list
//
// NOTE: repository needs a live DB connection (same runtime wiring as the
// Nest app). Wire `SlackTeamsRepository` with the app's Kysely db handle
// here before use in production; tests inject a fake repository instead.
const repository = new SlackTeamsRepository();

planCommand(process.argv.slice(2), {
  repository,
  print: (line) => process.stdout.write(`${line}\n`),
}).catch((error: Error) => {
  process.stderr.write(`plan failed: ${error.message}\n`);
  process.exit(1);
});
