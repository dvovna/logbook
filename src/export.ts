import { parseArgs } from 'util';
import { NestFactory } from '@nestjs/core';
import { ExportCommandModule } from 'src/workspace-export/command/export-command.module';
import { exportToFolder } from 'src/workspace-export/command/export-to-folder';

// Everything a workspace put into Logbook, without Slack: for one too big to
// send there, or one that uninstalled the app and isn't deleted yet.
//
//   pnpm export:workspace --team T0123ABCD --out ./export
//
// In the Docker image: node dist/export.js. It needs only DATABASE_URL.

const USAGE =
  'Usage: pnpm export:workspace --team <Slack workspace ID, T…> --out <folder>';

const readArgs = () => {
  try {
    return parseArgs({
      options: { team: { type: 'string' }, out: { type: 'string' } },
    }).values;
  } catch (error) {
    throw new Error(`${(error as Error).message}\n\n${USAGE}`, {
      cause: error,
    });
  }
};

async function main() {
  const { team, out } = readArgs();

  if (!team || !out) {
    throw new Error(USAGE);
  }

  const context = await NestFactory.createApplicationContext(
    ExportCommandModule,
    { logger: ['error', 'warn'], abortOnError: false },
  );

  try {
    const paths = await exportToFolder(context, { team, out });

    process.stdout.write(`Written:\n${paths.join('\n')}\n`);
  } finally {
    await context.close();
  }
}

main().catch((error: Error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
