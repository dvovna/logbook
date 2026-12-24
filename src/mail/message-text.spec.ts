import { mentionedIn, plainTextOf, subjectOf } from 'src/mail/message-text';

const names = new Map([['U1', 'Ann Lee']]);

describe('message as email', () => {
  it('takes the marks off a message', () => {
    expect(
      plainTextOf(
        {
          text: '✅ *Approved* by <@U1> and <@U2|x>: _see_ <https://a.test/b?c=1|the page> &lt;b&gt; &amp; more, 2*3*4 a_b_c',
        },
        names,
      ),
    ).toBe(
      '✅ Approved by Ann Lee and someone: see the page (https://a.test/b?c=1) <b> & more, 2*3*4 a_b_c',
    );
  });

  it('has no Slack picture codes, and names places on the web', () => {
    const text = plainTextOf(
      {
        text: ":inbox_tray: *Ann* at 10:30: see 🕒 My time :x:\nHome → 📤 Submit for Approval. Decide them under ✅ Approvals on Logbook's Home. Home → 🔔 Reminders.",
      },
      names,
    );

    expect(text).toBe(
      'Ann at 10:30: see My time\nMy time → Fill in the week. Decide them under Approvals. Account → Reminders.',
    );
    expect(subjectOf(text)).toBe('Ann at 10:30: see My time');
  });

  it('says what the blocks say, not the buttons', () => {
    const payload = {
      blocks: [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: '⏳ Request of <@U1>' },
        },
        {
          type: 'context',
          elements: [{ type: 'mrkdwn', text: 'Balance: 5' }],
        },
        {
          type: 'actions',
          elements: [
            { type: 'button', text: { type: 'plain_text', text: 'Approve' } },
          ],
        },
      ],
    } as never;

    expect(plainTextOf(payload, names)).toBe(
      '⏳ Request of Ann Lee\n\nBalance: 5',
    );
    expect(mentionedIn(payload)).toEqual(['U1']);
  });

  it('makes a subject of the first line', () => {
    expect(subjectOf('🏖️ ✅ Your request was approved\n\nMore')).toBe(
      'Your request was approved',
    );
    expect(subjectOf('x'.repeat(200))).toHaveLength(120);
    expect(subjectOf('🎉')).toBe('Logbook');
  });
});
