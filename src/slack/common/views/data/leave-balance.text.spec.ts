import { correctionDetails } from '@modules/slack/common/views/data/leave-balance.text';

describe('correctionDetails', () => {
  it("shows a monthly policy's correction with one decimal", () => {
    expect(
      correctionDetails(
        {
          balanceOn: '2026-02-10',
          days: 1.6666666666666665,
          workingDays: -0.33333333333333304,
          bonusDays: null,
        },
        { days: true, workingDays: true },
      ),
    ).toEqual(['*+1.7* correction', '*-0.3* working correction']);
  });
});
