import { PlanService } from '@modules/slack-teams/plan.service';
import { SlackTeamsRepository } from '@modules/slack-teams/slack-teams.repository';

// #163 manual plan admin (no Stripe yet): set/list workspace plans by hand.
//   pnpm plan:set <slackTeamId> pro --until 2027-01-31
//   pnpm plan:set <slackTeamId> free
//   pnpm plan:list
// Later the Stripe webhook (#145) sets the same columns automatically.

export interface PlanCommandDeps {
  repository: SlackTeamsRepository;
  print: (line: string) => void;
}

export async function planCommand(
  args: string[],
  { repository, print }: PlanCommandDeps,
): Promise<void> {
  const [command, slackTeamId, planRaw, ...rest] = args;

  if (command === 'list') {
    const rows = await repository.findWithPlans();
    if (rows.length === 0) {
      print('No workspaces found.');
      return;
    }
    for (const row of rows) {
      print(
        `${row.slack_id}\t${row.plan}\ttrial_until=${row.trial_until ?? '-'}\tpaid_until=${row.paid_until ?? '-'}`,
      );
    }
    return;
  }

  if (command === 'set') {
    if (!slackTeamId || (planRaw !== 'free' && planRaw !== 'pro')) {
      throw new Error('Usage: plan:set <slackTeamId> free|pro [--until YYYY-MM-DD]');
    }

    let paidUntil: string | null = null;
    const untilIndex = rest.indexOf('--until');
    if (untilIndex >= 0) {
      const raw = rest[untilIndex + 1];
      const parsed = raw ? Date.parse(raw) : NaN;
      if (!raw || Number.isNaN(parsed)) {
        throw new Error(`Invalid --until date: ${raw ?? '(missing)'}`);
      }
      paidUntil = new Date(parsed).toISOString();
    }

    await repository.setPlan(slackTeamId, planRaw, paidUntil);
    print(`Plan for ${slackTeamId} set to ${planRaw}${paidUntil ? ` until ${paidUntil}` : ''}.`);
    return;
  }

  throw new Error('Usage: plan:set <slackTeamId> free|pro [--until YYYY-MM-DD] | plan:list');
}

// Re-exported for tests/callers that only need the pure check.
export { PlanService };
