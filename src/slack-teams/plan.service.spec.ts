import { PlanService } from '@modules/slack-teams/plan.service';
import { SlackTeamsRepository } from '@modules/slack-teams/slack-teams.repository';

const NOW = new Date('2026-12-10T12:00:00Z');

function team(overrides: Partial<{ plan: string; trial_until: string | null; paid_until: string | null }> = {}) {
  return { plan: 'free', trial_until: null, paid_until: null, ...overrides };
}

describe('PlanService.isProAt (#163)', () => {
  it('free without trial is not pro', () => {
    expect(PlanService.isProAt(team(), NOW)).toBe(false);
  });

  it('active trial is pro', () => {
    expect(PlanService.isProAt(team({ trial_until: '2026-12-20T00:00:00Z' }), NOW)).toBe(true);
  });

  it('expired trial is not pro', () => {
    expect(PlanService.isProAt(team({ trial_until: '2026-12-01T00:00:00Z' }), NOW)).toBe(false);
  });

  it('pro with future paid_until is pro', () => {
    expect(
      PlanService.isProAt(team({ plan: 'pro', paid_until: '2027-01-31T00:00:00Z' }), NOW),
    ).toBe(true);
  });

  it('pro within 7-day grace after paid_until is still pro', () => {
    expect(
      PlanService.isProAt(team({ plan: 'pro', paid_until: '2026-12-05T00:00:00Z' }), NOW),
    ).toBe(true);
  });

  it('pro past grace is not pro', () => {
    expect(
      PlanService.isProAt(team({ plan: 'pro', paid_until: '2026-11-20T00:00:00Z' }), NOW),
    ).toBe(false);
  });

  it('pro granted by hand without expiry stays pro', () => {
    expect(PlanService.isProAt(team({ plan: 'pro', paid_until: null }), NOW)).toBe(true);
  });
});

describe('PlanService.hasFeature (#163)', () => {
  const saved = process.env.FEATURE_PLANS_ENABLED;

  afterEach(() => {
    if (saved === undefined) delete process.env.FEATURE_PLANS_ENABLED;
    else process.env.FEATURE_PLANS_ENABLED = saved;
  });

  it('plans off (default/self-host) grants every feature without a DB read', async () => {
    delete process.env.FEATURE_PLANS_ENABLED;
    const repo = { findOne: jest.fn() } as unknown as SlackTeamsRepository;
    const service = new PlanService(repo);

    await expect(service.hasFeature('team-1', 'receipts')).resolves.toBe(true);
    expect(repo.findOne).not.toHaveBeenCalled();
  });

  it('plans on: free workspace is denied, pro workspace allowed', async () => {
    process.env.FEATURE_PLANS_ENABLED = 'true';
    const repo = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce(team())
        .mockResolvedValueOnce(team({ plan: 'pro', paid_until: '2027-01-31T00:00:00Z' })),
    } as unknown as SlackTeamsRepository;
    const service = new PlanService(repo);

    await expect(service.hasFeature('team-1', 'receipts')).resolves.toBe(false);
    await expect(service.hasFeature('team-2', 'receipts')).resolves.toBe(true);
  });
});
