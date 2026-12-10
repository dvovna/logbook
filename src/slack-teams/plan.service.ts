import { Injectable } from '@nestjs/common';
import { SlackTeamsRepository } from '@modules/slack-teams/slack-teams.repository';
import ISlackTeamViewModel from '@modules/slack-teams/types/slack-team.interface';

// #163: the single paid-feature check. Plans are OFF unless
// FEATURE_PLANS_ENABLED=true, so self-hosting keeps every feature.
// When on: true while in trial (trial_until), or Pro until paid_until
// plus a 7-day grace. The Stripe webhook (#145) will set the same
// columns later — this check never changes when it lands.
export const PAID_FEATURES = ['time_tracking', 'billing_reports', 'receipts'] as const;
export type PaidFeature = (typeof PAID_FEATURES)[number];

const PLAN_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class PlanService {
  public constructor(private readonly slackTeamsRepository: SlackTeamsRepository) {}

  public plansEnabled(): boolean {
    return process.env.FEATURE_PLANS_ENABLED === 'true';
  }

  public async hasFeature(slackTeamId: string, _feature: PaidFeature): Promise<boolean> {
    if (!this.plansEnabled()) return true;

    const team = await this.slackTeamsRepository.findOne({ id: slackTeamId });
    if (!team) return false;

    return PlanService.isProAt(team, new Date());
  }

  // Pure check, separated for unit tests without a database.
  public static isProAt(
    team: Pick<ISlackTeamViewModel, 'plan' | 'trial_until' | 'paid_until'>,
    now: Date,
  ): boolean {
    const at = now.getTime();

    if (team.trial_until && Date.parse(team.trial_until) > at) return true;
    if (team.plan !== 'pro') return false;
    if (!team.paid_until) return true; // Pro granted by hand, no expiry set.
    return Date.parse(team.paid_until) + PLAN_GRACE_MS > at;
  }
}
