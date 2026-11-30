import VacationType from '@common/enums/vacation-type.enum';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import { ITimeOffMonthRow } from '@modules/vacation-requests/types/vacation-export.types';
import {
  timeOffCsv,
  timeOffIntro,
} from '@modules/slack/tabs/vacation-requests/services/time-off-export.service';

const row = (fields: Partial<ITimeOffMonthRow> = {}): ITimeOffMonthRow => ({
  month: '2026-06',
  personName: 'Ann',
  email: 'ann@x.io',
  teamName: 'Alpha',
  type: VacationType.AnnualLeave,
  status: VacationRequestStatus.Approved,
  fromDate: '2026-06-29',
  toDate: '2026-06-30',
  calendarDays: 2,
  workingDays: 2,
  requestFrom: '2026-06-29',
  requestTo: '2026-07-03',
  ...fields,
});

const linesOf = (csv: string) => csv.replace('﻿', '').split('\r\n');

describe('timeOffCsv', () => {
  it('writes the header and a line per row with the labels', () => {
    expect(
      linesOf(
        timeOffCsv([
          row(),
          row({
            teamName: null,
            type: VacationType.SickLeave,
            status: VacationRequestStatus.Pending,
          }),
        ]),
      ),
    ).toEqual([
      'Month,Person,Email,Team,Type,From,To,Calendar days,Working days,Status,Request from,Request to',
      '2026-06,Ann,ann@x.io,Alpha,Annual leave,2026-06-29,2026-06-30,2,2,Approved,2026-06-29,2026-07-03',
      '2026-06,Ann,ann@x.io,,Sick leave,2026-06-29,2026-06-30,2,2,Pending,2026-06-29,2026-07-03',
      '',
    ]);
  });

  it('keeps a name that starts like a formula from running', () => {
    expect(linesOf(timeOffCsv([row({ personName: '=1+1' })]))[1]).toMatch(
      /^2026-06,'=1\+1,/,
    );
  });
});

describe('timeOffIntro', () => {
  it('says what all requests hold', () => {
    expect(timeOffIntro({}, [row(), row()], 1)).toBe(
      '📄 Time off, all requests: 1 request, 2 lines.',
    );
  });

  it('names the filters', () => {
    expect(
      timeOffIntro(
        {
          userId: 'ann',
          teamId: 'alpha',
          year: 2026,
          type: VacationType.AnnualLeave,
          status: VacationRequestStatus.Approved,
        },
        [row({ personName: 'Ann <b>' })],
        2,
      ),
    ).toBe(
      '📄 Time off, Ann &lt;b&gt;, Alpha, 2026, Annual leave, Approved: 2 requests, 1 line.',
    );
  });
});
