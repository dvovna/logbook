import { vacationRequestLock } from 'src/database/advisory-locks';
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { VacationRequestsRepository } from '@modules/vacation-requests/repositories/vacation-requests.repository';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { TransactionService } from 'src/database/transaction.service';
import getDaysBetweenDates from '@common/utils/get-days-between-dates';
import { IVacationRequestViewModel } from '@modules/vacation-requests/types/vacation-request.interface';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import VacationType from '@common/enums/vacation-type.enum';
import { ISearchParams, ISearchResult } from '@common/types/pagination.types';
import { RepositoryFilter } from '@common/repositories/repository.types';
import { IUserViewModel } from '@modules/users/types/user.interface';
import {
  VacationRequestsValidationService,
  ACTIVE_REQUEST_STATUSES,
} from '@modules/vacation-requests/services/vacation-requests-validation.service';
import { VacationDaysCalculationService } from '@modules/vacation-requests/services/vacation-days-calculation.service';
import { TeamRulesService } from '@modules/teams/services/team-rules.service';
import { vacationPolicyOfTeam } from '@modules/teams/utils/team-rules.utils';
import { UsersService } from '@modules/users/services/users.service';
import { getDateOnly } from '@common/utils/date.utils';
import { shiftDay, todayIso } from '@common/utils/period-presets';
import VacationRequestEvent from '@modules/vacation-requests/events/vacation-request-event.enum';
import { ValidationError } from '@common/errors/validation.error';
import {
  VacationRequestCreatedEvent,
  VacationRequestUpdatedEvent,
} from '@modules/vacation-requests/events/vacation-request.events';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { isPeopleAdmin } from '@modules/users/utils/people-admin-roles';
import {
  assertCommentForOther,
  assertCommentLength,
  assertRequestPeriod,
  assertVacationType,
} from '@modules/vacation-requests/utils/vacation-request-input.utils';
import { RequestWorkflowService } from '@modules/request-workflows/services/request-workflow.service';
import {
  IVacationRequestCreateParams,
  IVacationRequestFindParams,
  IVacationRequestUpdate,
  IVacationRequestUpdateParams,
} from '@modules/vacation-requests/types/vacation-request-params.types';

type ISearchRequestsParams = ISearchParams<IVacationRequestFindParams>;

// Rows per insert: a statement takes at most 65535 parameters, and a
// vacation row has at most 15.
const INSERT_CHUNK_ROWS = 2000;

const OWN_APPROVAL_MESSAGE =
  "You can't approve your own time off. Set the status to Pending, and it goes to your approvers.";

// The value of a read started beside others, or its error.
const settled = <T>(result: PromiseSettledResult<T>): T => {
  if (result.status === 'rejected') {
    throw result.reason;
  }

  return result.value;
};

interface IVacationRequestsService {
  create(
    createParams: IVacationRequestCreateParams,
    user: IUserViewModel,
  ): Promise<IVacationRequestViewModel>;
  findOneWithValidation(
    findParams: IVacationRequestFindParams,
  ): Promise<IVacationRequestViewModel>;
  findMany(
    findParams: IVacationRequestFindParams,
  ): Promise<IVacationRequestViewModel[]>;
  search(
    searchParams: ISearchRequestsParams,
  ): Promise<ISearchResult<IVacationRequestViewModel>>;
}

@Injectable()
export class VacationRequestsService implements IVacationRequestsService {
  public constructor(
    private readonly vacationRequestsRepository: VacationRequestsRepository,
    private readonly vacationRequestsValidator: VacationRequestsValidationService,
    private readonly workingDaysCalculationService: VacationDaysCalculationService,
    private readonly teamRulesService: TeamRulesService,
    private readonly eventEmitter: EventEmitter2,
    private readonly usersService: UsersService,
    private readonly transactions: TransactionService,
    private readonly requestWorkflowService: RequestWorkflowService,
    private readonly slackTeamsService: SlackTeamsService,
  ) {}

  public async create(
    createParams: IVacationRequestCreateParams,
    user: IUserViewModel,
  ) {
    const { userId, teamId, startDate, endDate, type } = createParams;

    this.assertCanCreate(createParams, user);
    assertRequestPeriod(startDate, endDate);
    assertVacationType(type);
    assertCommentLength(createParams.userComment);
    assertCommentForOther(type, createParams.userComment);

    if (
      userId === user.id &&
      createParams.status === VacationRequestStatus.Approved
    ) {
      await this.assertNobodyElseApproves(user);
    }

    await this.vacationRequestsValidator.validateRequestLimits(
      userId,
      user.slack_team_id,
    );

    if (ACTIVE_REQUEST_STATUSES.includes(createParams.status)) {
      await this.vacationRequestsValidator.validateNoOverlap({
        userId,
        slackTeamId: user.slack_team_id,
        startDate,
        endDate,
      });
    }

    const workingDates = await this.findWorkingDates(
      startDate,
      endDate,
      teamId,
      user,
    );
    const workingDays = workingDates.length;

    const calendarDays = getDaysBetweenDates(
      createParams.startDate,
      createParams.endDate,
    );

    // HR may record a rejected or canceled request, which uses no days.
    if (ACTIVE_REQUEST_STATUSES.includes(createParams.status)) {
      await this.vacationRequestsValidator.validateDaysRequested(
        { startDate, endDate, workingDates },
        type,
        await this.getRequestOwner(userId, user),
      );
    }

    const now = new Date().toISOString();
    const vacationRecord = {
      user_id: createParams.userId,
      team_id: createParams.teamId,
      start_date: createParams.startDate.toISOString(),
      end_date: createParams.endDate.toISOString(),
      days: calendarDays,
      working_days: workingDays,
      type,
      status: createParams.status,
      user_comment: createParams.userComment || null,
      slack_team_id: user.slack_team_id,
      created_at: now,
      updated_at: now,
      created_by: user.id,
      updated_by: user.id,
    };

    // The listeners save the jobs that follow a new request (its approval,
    // an offer to log it as time) in its transaction: emitAsync.
    return this.transactions.transaction(async () => {
      await this.slackTeamsService.assertTimeOffEnabled(user.slack_team_id);

      const request =
        await this.vacationRequestsRepository.create(vacationRecord);

      await this.eventEmitter.emitAsync(
        VacationRequestEvent.Created,
        new VacationRequestCreatedEvent(request, user),
      );

      return request;
    });
  }

  // Checks an edit and writes nothing: applyUpdate writes what passed.
  // What the checks read is read at once where it can be (the request and
  // its person, then their team, the overlaps and the balance, then the
  // team's holidays), and checked in the order below.
  public async checkUpdate(
    { id, slackTeamId }: IVacationRequestFindParams,
    updateParams: IVacationRequestUpdateParams,
    user: IUserViewModel,
  ): Promise<IVacationRequestUpdate> {
    const [existingRequest, chosenOwner] = await Promise.all([
      this.findOneWithValidation({ id, slackTeamId }),
      updateParams.userId !== undefined
        ? this.getRequestOwner(updateParams.userId, user)
        : null,
    ]);

    const {
      startDate = new Date(existingRequest.start_date),
      endDate = new Date(existingRequest.end_date),
      type = existingRequest.type,
      userComment,
      status,
      userId,
    } = updateParams;
    const teamId = chosenOwner?.team_id;

    const hasDatesChanged =
      (updateParams.startDate &&
        getDateOnly(updateParams.startDate) !== existingRequest.start_date) ||
      (updateParams.endDate &&
        getDateOnly(updateParams.endDate) !== existingRequest.end_date);

    // Only what changes is checked: a cancel must work on a request whose
    // old dates or comment wouldn't pass today.
    if (hasDatesChanged) {
      assertRequestPeriod(startDate, endDate);
    }

    if (updateParams.type !== undefined) {
      assertVacationType(type);
    }

    assertCommentLength(userComment);

    if (updateParams.type !== undefined || userComment !== undefined) {
      assertCommentForOther(
        type,
        userComment !== undefined ? userComment : existingRequest.user_comment,
      );
    }

    const calendarDays = getDaysBetweenDates(startDate, endDate);
    const finalStatus = status ?? existingRequest.status;
    const isStatusChanged =
      status !== undefined && status !== existingRequest.status;
    const isUserChanged =
      userId !== undefined && userId !== existingRequest.user_id;
    const isTypeChanged =
      updateParams.type !== undefined && type !== existingRequest.type;
    const userTeamId = teamId || existingRequest.team?.id;
    // The balance counts active requests: one that becomes active, or whose
    // days, type or person change, is checked against it.
    const checksBalance =
      ACTIVE_REQUEST_STATUSES.includes(finalStatus) &&
      (hasDatesChanged ||
        isTypeChanged ||
        isUserChanged ||
        !ACTIVE_REQUEST_STATUSES.includes(existingRequest.status));

    const approvesOwn = this.approvesOwn(existingRequest, updateParams, user);

    if (approvesOwn) {
      await this.assertNobodyElseApproves(user);
    }

    const [workingDatesResult, overlapResult, usageResult] =
      await Promise.allSettled([
        this.findWorkingDates(startDate, endDate, userTeamId, user),
        ACTIVE_REQUEST_STATUSES.includes(finalStatus) &&
        (hasDatesChanged || isStatusChanged || isUserChanged)
          ? this.vacationRequestsValidator.validateNoOverlap({
              userId: userId ?? existingRequest.user_id,
              slackTeamId: user.slack_team_id,
              startDate,
              endDate,
              excludeRequestId: existingRequest.id,
            })
          : null,
        checksBalance
          ? Promise.resolve(
              chosenOwner ??
                this.getRequestOwner(existingRequest.user_id, user),
            ).then((owner) =>
              this.vacationRequestsValidator.getUsage(
                owner,
                { startDate, endDate },
                { excludeRequestId: existingRequest.id },
              ),
            )
          : null,
      ]);
    const workingDates = settled(workingDatesResult);
    const workingDays = workingDates.length;

    settled(overlapResult);

    if (checksBalance) {
      this.vacationRequestsValidator.checkDaysRequested(
        { startDate, endDate, workingDates },
        type,
        settled(usageResult)!,
      );
    }

    return {
      checked: existingRequest,
      changes: updateParams,
      teamId,
      days: calendarDays,
      workingDays,
      mayApproveOwn: approvesOwn,
    };
  }

  // Writes an edit that passed checkUpdate, in the caller's transaction and
  // under the request's lock, which the caller takes. Emits nothing: the
  // caller tells of the change once it has committed.
  public async applyUpdate(
    {
      checked,
      changes,
      teamId,
      days,
      workingDays,
      mayApproveOwn,
    }: IVacationRequestUpdate,
    user: IUserViewModel,
    assertCurrent?: (current: IVacationRequestViewModel) => void,
  ) {
    const { id, slack_team_id: slackTeamId } = checked;

    this.transactions.assertHolds(vacationRequestLock(id));

    // The request as it is under the lock: a workflow approval or another
    // edit may have changed it since the checks read it, and the caller
    // compares with it.
    const previous = await this.findOneWithValidation({ id, slackTeamId });

    assertCurrent?.(previous);
    await this.slackTeamsService.assertTimeOffEnabled(slackTeamId);

    // The checks read a request that was approved then, and isn't now.
    if (!mayApproveOwn && this.approvesOwn(previous, changes, user)) {
      throw new ForbiddenException(OWN_APPROVAL_MESSAGE);
    }

    const request = await this.vacationRequestsRepository.update(
      {
        id,
        slack_team_id: slackTeamId,
      },
      {
        ...(changes.startDate !== undefined
          ? { start_date: changes.startDate.toISOString() }
          : {}),
        ...(changes.endDate !== undefined
          ? { end_date: changes.endDate.toISOString() }
          : {}),
        type: changes.type ?? checked.type,
        ...(changes.userComment !== undefined
          ? { user_comment: changes.userComment }
          : {}),
        ...(changes.status !== undefined ? { status: changes.status } : {}),
        // A rejection's reason goes with it; an edit gives none of its own.
        ...(changes.status !== undefined && changes.status !== previous.status
          ? { rejection_reason: null }
          : {}),
        ...(changes.userId !== undefined ? { user_id: changes.userId } : {}),
        ...(teamId !== undefined ? { team_id: teamId } : {}),
        ...(days !== checked.days ? { days } : {}),
        ...(workingDays !== checked.working_days
          ? { working_days: workingDays }
          : {}),
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      },
    );

    return { previous, request };
  }

  // What the user may cancel now (isCancelable), soonest first.
  public async findCancelable(
    user: IUserViewModel,
  ): Promise<IVacationRequestViewModel[]> {
    const own = { userId: user.id, slackTeamId: user.slack_team_id };
    const [pending, upcoming] = await Promise.all([
      this.findMany({ ...own, statuses: [VacationRequestStatus.Pending] }),
      this.findMany({
        ...own,
        statuses: [VacationRequestStatus.Approved],
        startDate: shiftDay(todayIso(), 1),
      }),
    ]);

    return [...pending, ...upcoming].sort((a, b) =>
      a.start_date.localeCompare(b.start_date),
    );
  }

  // The requester's own request, while it waits for approval or, approved,
  // until its first day (UTC, as the app runs). A time off that has started
  // is shortened by HR or an admin, not canceled. TimeOffChangesService.cancel
  // checks it before the cancel and again under the request's lock.
  public assertCanCancel(
    request: IVacationRequestViewModel,
    user: IUserViewModel,
  ) {
    if (request.user_id !== user.id) {
      throw new ForbiddenException(
        'You can cancel only your own vacation requests',
      );
    }

    if (request.status === VacationRequestStatus.Pending) {
      return;
    }

    if (request.status !== VacationRequestStatus.Approved) {
      throw new ValidationError(
        "Only pending requests, or approved time off that hasn't started, can be canceled",
      );
    }

    if (request.start_date <= todayIso()) {
      throw new ValidationError(
        "Time off that has started can't be canceled. Ask HR to change it.",
      );
    }
  }

  public findOne(
    params: IVacationRequestFindParams,
  ): Promise<IVacationRequestViewModel | null> {
    return this.vacationRequestsRepository.findOne(this.getFindQuery(params));
  }

  public async findOneWithValidation(
    findParams: IVacationRequestFindParams,
  ): Promise<IVacationRequestViewModel> {
    const request = await this.findOne(findParams);

    if (!request) {
      throw new NotFoundException('Vacation Request not found');
    }

    return request;
  }

  public async findMany(params: IVacationRequestFindParams) {
    return await this.vacationRequestsRepository.findMany(
      this.getFindQuery(params),
    );
  }

  public findYears(slackTeamId: string, userId?: string) {
    return this.vacationRequestsRepository.findYears(slackTeamId, userId);
  }

  // Of any status, as MAX_REQUESTS_PER_USER counts them.
  public countByUser(slackTeamId: string): Promise<Map<string, number>> {
    return this.vacationRequestsRepository.countByUser(slackTeamId);
  }

  // The pending requests whose approval found nobody who could decide them
  // (awaits_approvers), or only `requestId` while it is one of them.
  public findAwaitingApprovers(slackTeamId: string, requestId?: string) {
    return this.vacationRequestsRepository.findMany({
      slack_team_id: slackTeamId,
      status: VacationRequestStatus.Pending,
      awaits_approvers: true,
      ...(requestId ? { id: requestId } : {}),
    });
  }

  // Marks the request as waiting for anyone who can approve it, or not any
  // more. Not an edit: who changed the request last stays.
  public async setAwaitsApprovers(
    request: IVacationRequestViewModel,
    awaitsApprovers: boolean,
  ) {
    if (!!request.awaits_approvers === awaitsApprovers) {
      return;
    }

    await this.vacationRequestsRepository.updateMany(
      { id: request.id, slack_team_id: request.slack_team_id },
      { awaits_approvers: awaitsApprovers },
    );
  }

  public async search(
    params: ISearchRequestsParams,
  ): Promise<ISearchResult<IVacationRequestViewModel>> {
    return this.vacationRequestsRepository.search({
      filters: this.getFindQuery(params.filters),
      page: params.page,
      pageSize: params.pageSize,
      orderBy: params.orderBy,
      searchTerm: params.searchTerm,
    });
  }

  // Closes the request's approvals and deletes it, in the caller's
  // transaction and under the request's lock, which the caller takes.
  // Its approval workflow is deleted with it; the approvers' messages lose
  // their buttons, as on a cancel, once the delete has committed. The
  // workflow's lock comes after the request's.
  public async applyDelete(
    request: IVacationRequestViewModel,
    user: IUserViewModel,
  ) {
    this.transactions.assertHolds(vacationRequestLock(request.id));
    await this.slackTeamsService.assertTimeOffEnabled(request.slack_team_id);
    await this.requestWorkflowService.closeBeforeDelete(request.id, user);
    await this.vacationRequestsRepository.deleteMany(
      this.getFindQuery({ id: request.id, slackTeamId: request.slack_team_id }),
    );
  }

  // Sets the outcome of the approval workflow if the request still waits for
  // it, in one statement. Null when it was decided (e.g. by another approver
  // at the same time, or by HR with Edit Request) or canceled in the
  // meantime. The listeners of the change run in its transaction (the
  // caller's, if any). Under the request's lock, as an edit or a cancel is:
  // one that read the request as pending would otherwise overwrite this
  // outcome, and tell of its own as well.
  public finishPending(
    { id, slackTeamId }: { id: string; slackTeamId: string },
    status: VacationRequestStatus.Approved | VacationRequestStatus.Rejected,
    decidedBy: IUserViewModel,
    rejectionReason?: string,
  ) {
    return this.transactions.transaction(async () => {
      await this.transactions.lock(vacationRequestLock(id));

      const [finished] = await this.vacationRequestsRepository.updateMany(
        {
          id,
          slack_team_id: slackTeamId,
          status: VacationRequestStatus.Pending,
        },
        {
          status,
          rejection_reason:
            status === VacationRequestStatus.Rejected
              ? rejectionReason || null
              : null,
          updated_by: decidedBy.id,
          updated_at: new Date().toISOString(),
        },
      );

      if (!finished) {
        return null;
      }

      await this.eventEmitter.emitAsync(
        VacationRequestEvent.Updated,
        new VacationRequestUpdatedEvent(finished, decidedBy),
      );

      return finished;
    });
  }

  // Adds a leave history file's leaves as approved and marked with its
  // upload, in the caller's transaction and in the same few statements
  // however many there are. They were taken or agreed already: no workflow,
  // no event, so nobody is asked or told. A leave's working days come from
  // the holidays of the policy its team follows.
  public async addImported(
    leaves: {
      userId: string;
      teamId: string | null;
      type: VacationType;
      startDate: string;
      endDate: string;
      comment: string | null;
    }[],
    importedBy: IUserViewModel,
    uploadId: string,
  ): Promise<IVacationRequestViewModel[]> {
    if (!leaves.length) {
      return [];
    }

    const slackTeamId = importedBy.slack_team_id;
    const spans = leaves.map((leave) => ({
      leave,
      startDate: new Date(leave.startDate),
      endDate: new Date(leave.endDate),
    }));
    const holidaysOfTeam = await this.readHolidaysOfTeams(slackTeamId, spans);
    const now = new Date().toISOString();
    const records = spans.map(({ leave, startDate, endDate }) => ({
      slack_team_id: slackTeamId,
      user_id: leave.userId,
      team_id: leave.teamId,
      start_date: leave.startDate,
      end_date: leave.endDate,
      days: getDaysBetweenDates(startDate, endDate),
      working_days: this.workingDaysCalculationService.workingDatesWithout(
        startDate,
        endDate,
        holidaysOfTeam(leave.teamId),
      ).length,
      type: leave.type,
      status: VacationRequestStatus.Approved,
      user_comment: leave.comment,
      leave_file_upload_id: uploadId,
      created_by: importedBy.id,
      updated_by: importedBy.id,
      created_at: now,
      updated_at: now,
    }));

    return this.transactions.transaction(() => this.insertInChunks(records));
  }

  // The reverse of addImported: deletes each leave of the upload that is
  // still as the upload left it, in one statement. Returns the IDs deleted.
  // Imported leaves are approved and have no workflow to close.
  public deleteImported(
    requests: { id: string; updatedAt: string }[],
    uploadId: string,
    slackTeamId: string,
  ): Promise<string[]> {
    return this.vacationRequestsRepository.deleteUnchanged(
      slackTeamId,
      uploadId,
      requests,
    );
  }

  private async insertInChunks(
    records: Parameters<VacationRequestsRepository['createMany']>[0],
  ) {
    const created: IVacationRequestViewModel[] = [];

    for (let from = 0; from < records.length; from += INSERT_CHUNK_ROWS) {
      created.push(
        ...(await this.vacationRequestsRepository.createMany(
          records.slice(from, from + INSERT_CHUNK_ROWS),
        )),
      );
    }

    return created;
  }

  // The enabled holidays over the vacations' days of a team's vacation
  // policy (the company rules' for no team): every policy's and every team's
  // at once.
  private async readHolidaysOfTeams(
    slackTeamId: string,
    vacations: { startDate: Date; endDate: Date }[],
  ): Promise<(teamId: string | null) => Set<string>> {
    if (!vacations.length) {
      return () => new Set();
    }

    const earliest = vacations.reduce(
      (first, { startDate }) => (startDate < first ? startDate : first),
      vacations[0].startDate,
    );
    const latest = vacations.reduce(
      (last, { endDate }) => (endDate > last ? endDate : last),
      vacations[0].endDate,
    );
    const [rules, holidays] = await Promise.all([
      this.teamRulesService.forWorkspace(slackTeamId),
      this.workingDaysCalculationService.holidayDatesByPolicy(
        slackTeamId,
        earliest,
        latest,
      ),
    ]);
    const policyOf = vacationPolicyOfTeam(rules);

    return (teamId) => {
      const policyId = policyOf(teamId);

      return (policyId && holidays.get(policyId)) || new Set();
    };
  }

  private getFindQuery(params: IVacationRequestFindParams): RepositoryFilter {
    return {
      ...(params.id ? { id: params.id } : {}),
      // An empty list matches nothing.
      ...(params.ids ? { id: params.ids } : {}),
      ...(params.userId ? { user_id: params.userId } : {}),
      ...(params.userIds ? { user_id: params.userIds } : {}),
      ...(params.statuses
        ? { status: { operator: 'in', value: params.statuses } }
        : {}),
      ...(params.type ? { type: params.type } : {}),
      ...(params.teamId ? { team_id: params.teamId } : {}),
      // An empty list matches nothing (a manager without teams).
      ...(params.teamIds
        ? { team_id: { operator: 'in', value: params.teamIds } }
        : {}),
      ...(params.year
        ? {
            start_date: { operator: 'lte', value: `${params.year}-12-31` },
            end_date: { operator: 'gte', value: `${params.year}-01-01` },
          }
        : {}),
      slack_team_id: params.slackTeamId,
      ...(params.startDate
        ? { start_date: { value: params.startDate, operator: 'gte' } }
        : {}),
      ...(params.overlapping
        ? {
            start_date: {
              operator: 'lte',
              value: params.overlapping.endDate,
            },
            end_date: {
              operator: 'gte',
              value: params.overlapping.startDate,
            },
          }
        : {}),
    };
  }

  // People request time off for themselves, and their request waits for
  // approval. Only HR and admins make one for someone else or with another
  // status (the admin form, e.g. to record time off already agreed).
  private assertCanCreate(
    { userId, status }: IVacationRequestCreateParams,
    actor: IUserViewModel,
  ) {
    if (isPeopleAdmin(actor.role)) {
      return;
    }

    if (userId !== actor.id) {
      throw new ForbiddenException(
        'You can request time off only for yourself',
      );
    }

    if (status !== VacationRequestStatus.Pending) {
      throw new ForbiddenException(
        'Only HR and admins can create a request that is not pending',
      );
    }
  }

  // Whether the edit leaves the actor with approved time off that nobody
  // approved as it then is: an approval of their own request, other dates or
  // another type of approved time off, or someone else's moved to them.
  private approvesOwn(
    request: IVacationRequestViewModel,
    { status, userId, type, startDate, endDate }: IVacationRequestUpdateParams,
    actor: IUserViewModel,
  ): boolean {
    if (
      (userId ?? request.user_id) !== actor.id ||
      (status ?? request.status) !== VacationRequestStatus.Approved
    ) {
      return false;
    }

    return (
      request.status !== VacationRequestStatus.Approved ||
      request.user_id !== actor.id ||
      (type !== undefined && type !== request.type) ||
      (startDate !== undefined &&
        getDateOnly(startDate) !== request.start_date) ||
      (endDate !== undefined && getDateOnly(endDate) !== request.end_date)
    );
  }

  // Nobody approves their own time off, unless nobody else could.
  private async assertNobodyElseApproves(actor: IUserViewModel) {
    if (await this.usersService.hasOtherPeopleAdmin(actor)) {
      throw new ForbiddenException(OWN_APPROVAL_MESSAGE);
    }
  }

  private async findWorkingDates(
    startDate: Date,
    endDate: Date,
    teamId: string | null | undefined,
    user: IUserViewModel,
  ) {
    const { vacationPolicyId } = await this.teamRulesService.forTeam(
      teamId,
      user.slack_team_id,
    );

    return this.workingDaysCalculationService.workingDates(
      startDate,
      endDate,
      vacationPolicyId,
      user.slack_team_id,
    );
  }

  // Whose vacation it is: the acting user, unless HR or an admin acts for
  // someone else. Their team's policy and their balance are what count.
  private async getRequestOwner(ownerId: string, actor: IUserViewModel) {
    if (ownerId === actor.id) {
      return actor;
    }

    return this.usersService.findOneWithValidation({
      id: ownerId,
      slackTeamId: actor.slack_team_id,
    });
  }
}
