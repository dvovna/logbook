import { TimeEntryStatus } from 'src/time-entries/enums/time-entry-status.enum';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { IOpenModalBaseParams } from '@modules/slack/common/services/base-tab.service';
import { View } from '@slack/types';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { TimeEntryFormModalView } from '@modules/slack/tabs/time-tracking/views/time-entry-form-modal.view';
import { TimeEntriesService } from 'src/time-entries/services/time-entries.service';
import { TimesheetWeekService } from 'src/time-entries/services/timesheet-week.service';
import { isTimeEntriesAdmin } from 'src/time-entries/constants/time-entries-admin-roles';

// What the owner's own form may change: it saves a draft.
const OPEN_STATUSES = [TimeEntryStatus.Draft, TimeEntryStatus.Rejected];

export interface ITimeEntryModalViewParams extends IOpenModalBaseParams {
  timeEntryId?: string;
  pageMetadata?: string;
  // Time logs' Add Time Entry: Admin and HR log for someone else there.
  forSomeone?: boolean;
}

@Injectable()
export class TimeEntryModalService {
  public constructor(
    private readonly timeEntryFormModalView: TimeEntryFormModalView,
    private readonly timeEntriesService: TimeEntriesService,
    private readonly timesheetWeekService: TimesheetWeekService,
  ) {}

  public async getModal({
    timeEntryId,
    user,
    errorMessage,
    pageMetadata = '',
    forSomeone = false,
  }: ITimeEntryModalViewParams): Promise<View> {
    const [projects, timeEntry] = await Promise.all([
      this.timesheetWeekService.allowedProjects(user),
      timeEntryId
        ? this.timeEntriesService.findOneWithValidation({
            id: timeEntryId,
            slackTeamId: user.slack_team_id,
          })
        : undefined,
    ]);

    // The ID comes from the client: only Admin and HR open others' entries.
    if (
      timeEntry &&
      timeEntry.user_id !== user.id &&
      !isTimeEntriesAdmin(user.role)
    ) {
      throw new ForbiddenException('You cannot edit this time entry.');
    }

    return this.timeEntryFormModalView.getView(
      {
        initialData: timeEntry,
        userProjects: projects,
        // HR and admins log their own time with everyone's form; the one with
        // a person field and the status is for someone else's time, and for
        // their own entry once it is submitted or approved: everyone's form
        // saves a draft.
        callbackId:
          isTimeEntriesAdmin(user.role) &&
          (forSomeone ||
            (timeEntry &&
              (timeEntry.user_id !== user.id ||
                !OPEN_STATUSES.includes(timeEntry.status))))
            ? ViewCallbackId.AdminTimeEntry
            : ViewCallbackId.UserTimeEntry,
        errorMessage,
        user,
      },
      {
        pageMetadata,
        id: timeEntryId,
      },
    );
  }
}
