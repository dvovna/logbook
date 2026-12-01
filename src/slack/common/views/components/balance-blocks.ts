import { AnyBlock } from '@slack/web-api';
import VacationType from '@common/enums/vacation-type.enum';
import { formatDays } from '@common/utils/format-days';
import { Accrual } from '@modules/vacation-policies/enums/accrual.enum';
import { VACATION_TYPE_LABELS } from '@modules/slack/common/views/data/labels';
import {
  correctionDetails,
  fileBalanceLine,
} from '@modules/slack/common/views/data/leave-balance.text';
import { IVacationPeriodUsageData } from '@modules/vacation-requests/types/user-vacations-usage-info.interface';
import { ILeaveBalance } from '@modules/vacation-requests/types/leave-balance.interface';

const annualLeaveBlock = (
  usage: IVacationPeriodUsageData['usage']['annual_leave'],
  limits: IVacationPeriodUsageData['limits'],
) => {
  const usedDays = usage.used ?? 0;
  const workingUsed = usage.working_days_used ?? 0;

  // Without a vacation policy (the team's or the company rules') nothing is
  // limited: there is no balance to show, only what was taken.
  if (!limits) {
    return unlimitedLeaveBlock(
      VACATION_TYPE_LABELS[VacationType.AnnualLeave].balance,
      usedDays,
    );
  }

  const details: string[] = [];

  if (usedDays > 0) {
    details.push(`*${usedDays}* used`);
  }

  if (workingUsed > 0 && workingUsed !== usedDays) {
    details.push(`*${workingUsed}* working`);
  }

  if (limits.carryoverDays > 0) {
    details.push(`+*${limits.carryoverDays}* carryover`);
  }

  details.push(
    ...correctionDetails(limits.correction, {
      days: true,
      workingDays: true,
    }),
  );

  const detailsText = details.length ? ` (${details.join(', ')})` : '';

  return {
    type: 'section',
    text: {
      type: 'mrkdwn',
      text:
        limits.accrual === Accrual.Monthly
          ? `${VACATION_TYPE_LABELS[VacationType.AnnualLeave].balance}: *${formatDays(usage.available ?? 0)} available now* / ${formatDays(limits.accrued.days)} of ${limits.vacationDays} accrued${detailsText}`
          : `${VACATION_TYPE_LABELS[VacationType.AnnualLeave].balance}: *${usage.available ?? 0} available* / ${limits.vacationDays} total${detailsText}`,
    },
  } as AnyBlock;
};

const unlimitedLeaveBlock = (title: string, used: number): AnyBlock => {
  return {
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: `${title}: ${used > 0 ? `*${used}* used · ` : ''}no limit (no vacation policy applies to you)`,
    },
  };
};

const bonusDaysBlock = (
  usage: IVacationPeriodUsageData['usage']['bonus_day'],
  limits: IVacationPeriodUsageData['limits'],
) => {
  const used = usage.used ?? 0;

  if (!limits) {
    return unlimitedLeaveBlock(
      VACATION_TYPE_LABELS[VacationType.BonusDay].balance,
      used,
    );
  }

  const details = [
    ...(used > 0 ? [`*${used}* used`] : []),
    ...correctionDetails(limits.correction, { bonusDays: true }),
  ];
  const detailsText = details.length ? ` (${details.join(', ')})` : '';

  return {
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: `${VACATION_TYPE_LABELS[VacationType.BonusDay].balance}: *${usage.available ?? 0} available* / ${limits.bonusDays} total${detailsText}`,
    },
  } as AnyBlock;
};

// A person's balance of the vacation year as Home and /vacations usage show
// it: annual leave, the file balance it holds, bonus days and what else was
// taken.
export const balanceBlocks = (
  vacationsUsageInfo: IVacationPeriodUsageData,
  fileBalance: ILeaveBalance | null,
): AnyBlock[] => {
  const blocks: AnyBlock[] = [];

  blocks.push(
    annualLeaveBlock(
      vacationsUsageInfo.usage.annual_leave,
      vacationsUsageInfo.limits,
    ),
  );

  if (fileBalance && vacationsUsageInfo.limits?.correction) {
    blocks.push({
      type: 'context',
      elements: [{ type: 'mrkdwn', text: fileBalanceLine(fileBalance) }],
    });
  }

  if (
    vacationsUsageInfo.usage.bonus_day.used > 0 ||
    vacationsUsageInfo.usage.bonus_day.available > 0
  ) {
    blocks.push(
      bonusDaysBlock(
        vacationsUsageInfo.usage.bonus_day,
        vacationsUsageInfo.limits,
      ),
    );
  }

  [
    VacationType.SickLeave,
    VacationType.UnpaidLeave,
    VacationType.Other,
  ].forEach((type) => {
    const leave =
      vacationsUsageInfo.usage[type as keyof typeof vacationsUsageInfo.usage];

    if (leave.used > 0) {
      const title = VACATION_TYPE_LABELS[type].balance;

      blocks.push({
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `${title}: *${leave.used}* used`,
        },
      });
    }
  });

  return blocks;
};
