import { parseArgs } from 'util';
import { NestFactory } from '@nestjs/core';
import { WorkspaceCommandModule } from 'src/accounts/command/workspace-command.module';
import { WorkspaceCommandService } from 'src/accounts/command/workspace-command.service';

// What only whoever runs the server can do for a workspace nobody
// administers any more:
//
//   pnpm workspace:manage make-admin --team T0123ABCD --email ann@example.com
//   pnpm workspace:manage delete --team T0123ABCD --name "Acme"
//
// In the Docker image: node dist/workspace.js. It needs only DATABASE_URL.

const USAGE = [
  'Usage:',
  '  pnpm workspace:manage make-admin --team <Slack workspace ID> --email <email>',
  '  pnpm workspace:manage delete --team <Slack workspace ID> --name <its name>',
].join('\n');

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      team: { type: 'string' },
      email: { type: 'string' },
      name: { type: 'string' },
    },
  });
  const { team, email, name } = values;
  const makesAdmin = positionals[0] === 'make-admin' && email;
  const deletes = positionals[0] === 'delete' && name;

  if (positionals.length !== 1 || !team || (!makesAdmin && !deletes)) {
    throw new Error(USAGE);
  }

  const context = await NestFactory.createApplicationContext(
    WorkspaceCommandModule,
    { logger: ['error', 'warn'], abortOnError: false },
  );

  try {
    const command = context.get(WorkspaceCommandService);

    if (makesAdmin) {
      await command.makeAdmin(team, email);
      process.stdout.write(`${email} is an admin now.\n`);
    } else {
      await command.delete(team, name!);
      process.stdout.write(`Deleted ${name} and everything in it.\n`);
    }
  } finally {
    await context.close();
  }
}

main().catch((error: Error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
