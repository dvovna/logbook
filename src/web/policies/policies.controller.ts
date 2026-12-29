import {
  Body,
  Get,
  Logger,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { z } from 'zod';
import { isRefusal } from '@common/errors/refusals';
import { ValidationError } from '@common/errors/validation.error';
import { COUNTRIES } from '@modules/holidays/constants/countries';
import HolidayImportService from '@modules/holidays/services/holiday-import.service';
import HolidaysService from '@modules/holidays/services/holidays.service';
import { CompanyRulesService } from '@modules/teams/services/company-rules.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { Accrual } from '@modules/vacation-policies/enums/accrual.enum';
import VacationPoliciesService from '@modules/vacation-policies/services/vacation-policies.service';
import IVacationPolicyViewModel from '@modules/vacation-policies/types/vacation-policy.interface';
import {
  policyFields,
  WORKING_DAYS_DONT_FIT,
  workingDaysFit,
} from '@modules/vacation-policies/utils/policy-fields.schema';
import {
  FormBody,
  isJustMade,
  OneAtATime,
  parsed,
  refusalOf,
  textIn,
} from 'src/web/pages/form';
import { FrameService } from 'src/web/pages/frame.service';
import { isUuid } from 'src/web/pages/ids';
import { page, WebPage } from 'src/web/pages/layout';
import { noticeOf, withNotice, nameSubject } from 'src/web/pages/notices';
import { sortIn } from 'src/web/pages/sort';
import {
  holidaysPage,
  IHolidayImport,
  IPolicyForm,
  policiesAddress,
  policiesPage,
  PoliciesSort,
  POLICY_COLUMNS,
  policyPage,
} from 'src/web/policies/policies.page';
import { Pages } from 'src/web/web-controller.decorator';
import { PeopleAdminGuard, SameOriginGuard } from 'src/web/web.guards';
import { RuleInputsValidationService } from 'src/workspace-setup/services/rule-inputs-validation.service';

const PATH = '/app/policies';
const formSchema = z
  .object({
    ...policyFields,
    accrual: z.enum(Object.values(Accrual), 'Choose how the days come.'),
  })
  .refine(workingDaysFit, WORKING_DAYS_DONT_FIT);

@Pages('app/policies', PeopleAdminGuard)
export class PoliciesController {
  private readonly logger = new Logger(PoliciesController.name);
  private readonly oneAtATime = new OneAtATime();

  public constructor(
    private readonly policiesService: VacationPoliciesService,
    private readonly companyRules: CompanyRulesService,
    private readonly ruleInputs: RuleInputsValidationService,
    private readonly holidaysService: HolidaysService,
    private readonly holidayImport: HolidayImportService,
    private readonly frame: FrameService,
  ) {}

  @Get()
  public async list(
    @Query('done') done: unknown,
    @Req() req: Request,
  ): Promise<string> {
    return page({
      ...(await this.readList(req.user!, sortOf(req))),
      notice: noticeOf(done, req),
    });
  }

  // Which policy the company rules name; the rest of them stays.
  @Post('company')
  @UseGuards(SameOriginGuard)
  public async setCompanyPolicy(
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const vacationPolicyId = textIn(body, 'policy') || null;

    if (vacationPolicyId && !isUuid(vacationPolicyId)) {
      throw new ValidationError('Choose a policy.');
    }

    const [company] = await Promise.all([
      this.companyRules.get(user.slack_team_id),
      this.ruleInputs.assertPolicyInWorkspace(vacationPolicyId, user),
    ]);

    await this.companyRules.update(
      user.slack_team_id,
      {
        hrApprovers: company.hr_approvers,
        hrApproversRule: company.hr_approvers_rule,
        notificationRecipients: company.approval_notification_recipients,
        vacationPolicyId,
      },
      user,
    );
    res.redirect(303, withNotice(PATH, 'saved'));
  }

  @Get('new')
  public async showNew(@Req() req: Request, @Res() res: Response) {
    await this.send(res, req.user!, null, {
      form: {
        name: '',
        vacation_days: '28',
        working_days: '20',
        bonus_days: '0',
        carryover_days: '0',
        accrual: Accrual.Yearly,
      },
    });
  }

  @Get(':id')
  public async show(
    @Param('id') id: string,
    @Query('done') done: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const policy = await this.find(user, id);

    await this.send(res, user, policy, {
      notice: noticeOf(done, req),
      form: {
        name: policy.name,
        vacation_days: String(policy.vacation_days),
        working_days: String(policy.working_days),
        bonus_days: String(policy.bonus_days),
        carryover_days: String(policy.carryover_days),
        accrual: policy.accrual,
      },
    });
  }

  @Post(':id')
  @UseGuards(SameOriginGuard)
  public async save(
    @Param('id') id: string,
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const policy = id === 'new' ? null : await this.find(user, id);
    const form: IPolicyForm = {
      name: textIn(body, 'name').trim(),
      vacation_days: textIn(body, 'vacation_days'),
      working_days: textIn(body, 'working_days'),
      bonus_days: textIn(body, 'bonus_days'),
      carryover_days: textIn(body, 'carryover_days'),
      accrual: textIn(body, 'accrual'),
    };

    try {
      const saved = await this.write(user, policy, form);

      nameSubject(res, policy ? 'saved' : 'created', saved.name);
      // A new policy lacks its holidays.
      res.redirect(
        303,
        policy
          ? withNotice(policiesAddress(sortOf(req)), 'saved')
          : withNotice(
              policiesAddress(sortOf(req), `/${saved.id}/holidays`),
              'created',
            ),
      );
    } catch (error) {
      await this.send(res, user, policy, { form, error: refusalOf(error) });
    }
  }

  @Get(':id/holidays')
  public async showHolidays(
    @Param('id') id: string,
    @Query('year') year: unknown,
    @Query('country') country: unknown,
    @Query('done') done: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const policy = await this.find(user, id);
    const toImport: IHolidayImport = {
      country: countryIn(country),
      regions: null,
    };
    let error: string | null = null;

    if (toImport.country) {
      try {
        toImport.regions = await this.holidayImport.regions(
          toImport.country,
          yearIn(year),
        );
      } catch (failure) {
        error = this.calendarFailure(failure);
      }
    }

    await this.sendHolidays(res, user, policy, {
      year: yearIn(year),
      toImport,
      error,
      notice: noticeOf(done, req),
      again: !!year || !!country,
    });
  }

  @Post(':id/holidays')
  @UseGuards(SameOriginGuard)
  public async importHolidays(
    @Param('id') id: string,
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const policy = await this.find(user, id);
    const year = yearIn(textIn(body, 'year'));
    const countryCode = countryIn(textIn(body, 'country'));

    let imported: number;

    try {
      if (!countryCode) {
        throw new ValidationError('Choose a country.');
      }

      imported = await this.holidayImport.import(
        {
          policyId: policy.id,
          countryCode,
          year,
          slackTeamId: user.slack_team_id,
          region: textIn(body, 'region') || undefined,
        },
        user,
      );
    } catch (failure) {
      await this.sendHolidays(res, user, policy, {
        year,
        toImport: { country: '', regions: null },
        error: this.calendarFailure(failure),
        again: true,
      });

      return;
    }

    res.redirect(
      303,
      withNotice(
        policiesAddress(sortOf(req), `/${id}/holidays`, { year }),
        imported ? 'imported' : 'nothing-imported',
      ),
    );
  }

  private async write(
    user: IUserViewModel,
    policy: IVacationPolicyViewModel | null,
    form: IPolicyForm,
  ): Promise<IVacationPolicyViewModel> {
    const data = parsed(formSchema, form);
    const params = {
      name: data.name,
      vacationDays: data.vacation_days,
      workingDays: data.working_days,
      bonusDays: data.bonus_days,
      carryoverDays: data.carryover_days,
      accrual: data.accrual,
    };
    const slackTeamId = user.slack_team_id;

    if (policy) {
      return this.policiesService.update(
        { id: policy.id, slackTeamId },
        params,
        user,
      );
    }

    return this.oneAtATime.run(user.id, async () => {
      const policies = await this.policiesService.findMany({ slackTeamId });
      const same = policies.find(
        (each) => each.name === params.name && isJustMade(each, user),
      );

      return same
        ? this.policiesService.update(
            { id: same.id, slackTeamId },
            params,
            user,
          )
        : (await this.policiesService.create({ ...params, slackTeamId }, user))
            .policy;
    });
  }

  // The calendar of public holidays is another site's (Nager.Date).
  private calendarFailure(error: unknown): string {
    if (isRefusal(error)) {
      return error.message;
    }

    this.logger.warn(
      `Could not read public holidays: ${(error as Error).message}`,
    );

    return "The calendar of public holidays doesn't answer. Try again later.";
  }

  private async find(
    user: IUserViewModel,
    id: string,
  ): Promise<IVacationPolicyViewModel> {
    if (!isUuid(id)) {
      throw new NotFoundException();
    }

    return this.policiesService.findOneWithValidation({
      id,
      slackTeamId: user.slack_team_id,
    });
  }

  private async send(
    res: Response,
    user: IUserViewModel,
    policy: IVacationPolicyViewModel | null,
    {
      form,
      error = null,
      notice,
    }: { form: IPolicyForm; error?: string | null; notice?: string | null },
  ) {
    res
      .status(error ? 400 : 200)
      .type('html')
      .send(
        page({
          ...(await this.readList(user, sortOf(res.req))),
          over: {
            title: policy?.name ?? 'Create a policy',
            kind: 'drawer',
            closes: policiesAddress(sortOf(res.req)),
            notice,
            again: !!error,
            unsaved: !!error,
            body: policyPage(policy, form, error, sortOf(res.req)),
          },
        }),
      );
  }

  private async readList(user: IUserViewModel, sort: PoliciesSort) {
    const slackTeamId = user.slack_team_id;
    const [policies, company, features] = await Promise.all([
      this.policiesService.findMany({ slackTeamId }),
      this.companyRules.get(slackTeamId),
      this.frame.read(user),
    ]);

    return {
      title: 'Policies',
      user,
      features,
      current: WebPage.Policies,
      action: { path: `${PATH}/new`, label: 'Create a policy' },
      body: policiesPage(
        policies.sort((a, b) => a.name.localeCompare(b.name)),
        company.vacation_policy_id,
        sort,
      ),
    };
  }

  private async sendHolidays(
    res: Response,
    user: IUserViewModel,
    policy: IVacationPolicyViewModel,
    {
      year,
      toImport,
      error,
      notice,
      again,
    }: {
      year: number;
      toImport: IHolidayImport;
      error: string | null;
      notice?: string | null;
      // Another year or country, in the panel that is open.
      again: boolean;
    },
  ) {
    const [list, holidays] = await Promise.all([
      this.readList(user, sortOf(res.req)),
      this.holidaysService.findMany({
        slackTeamId: user.slack_team_id,
        vacationPolicyId: policy.id,
      }),
    ]);

    res
      .status(error ? 400 : 200)
      .type('html')
      .send(
        page({
          ...list,
          over: {
            title: `Holidays of ${policy.name}`,
            kind: 'drawer',
            closes: policiesAddress(sortOf(res.req)),
            notice,
            again,
            nothingToLose: true,
            body: holidaysPage({
              policy,
              year,
              years: offeredYears(),
              holidays: holidays
                .filter(({ date }) => date.startsWith(String(year)))
                .sort((a, b) => a.date.localeCompare(b.date)),
              toImport,
              sort: sortOf(res.req),
              error,
            }),
          },
        }),
      );
  }
}

const sortOf = ({ query }: Request) => sortIn(query.sort, POLICY_COLUMNS);

const offeredYears = () => {
  const now = new Date().getUTCFullYear();

  return [now - 1, now, now + 1, now + 2];
};

const yearIn = (year: unknown): number =>
  offeredYears().find((each) => String(each) === year) ??
  new Date().getUTCFullYear();

const countryIn = (country: unknown): string =>
  COUNTRIES.find(({ code }) => code === country)?.code ?? '';
