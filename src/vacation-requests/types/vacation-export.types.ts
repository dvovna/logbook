import VacationType from '@common/enums/vacation-type.enum';
import VacationRequestStatus from '@common/enums/vacation-status.enum';

// The filters of All requests, which a time off CSV keeps to.
export interface IVacationExportFilters {
  userId?: string;
  teamId?: string;
  year?: number;
  type?: VacationType;
  status?: VacationRequestStatus;
}

// The part of one request that falls in one calendar month.
export interface ITimeOffMonthRow {
  // 'YYYY-MM'
  month: string;
  personName: string | null;
  email: string | null;
  teamName: string | null;
  type: VacationType;
  status: VacationRequestStatus;
  fromDate: string;
  toDate: string;
  calendarDays: number;
  workingDays: number;
  // The whole request, so that its months can be put together.
  requestFrom: string;
  requestTo: string;
}

export interface ITimeOffMonthRows {
  requestCount: number;
  rows: ITimeOffMonthRow[];
  // The viewer sees only the teams they manage, and named none of them.
  teamsOnly: boolean;
}
