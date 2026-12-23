import { escapeMrkdwn } from '@modules/slack/common/utils/mrkdwn.utils';
import { yearOptions } from '@common/utils/year-options';
import { Injectable } from '@nestjs/common';
import VacationPoliciesService from '@modules/vacation-policies/services/vacation-policies.service';
import ConfirmationModalView from '@modules/slack/common/views/components/confirmation-modal.view';
import BaseTabService, {
  IOpenModalBaseParams,
  IPublishBaseParams,
} from '@modules/slack/common/services/base-tab.service';
import { View } from '@slack/types/dist/views';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import {
  HolidaysTabView,
  IHolidaysTabMetadata,
} from '@modules/slack/tabs/holidays/views/holidays-tab.view';
import HolidaysService from '@modules/holidays/services/holidays.service';
import { HolidayModalView } from '@modules/slack/tabs/holidays/views/holiday-modal.view';
import {
  IImportRegions,
  ImportHolidaysModalView,
} from '@modules/slack/tabs/holidays/views/import-holidays-modal.view';
import { ConfigService } from '@nestjs/config';
import { jsonParse } from '@common/utils/json-parse';
import { TabId } from '@modules/slack/common/services/tab-navigation.service';
import { getDateOnly } from '@common/utils/date.utils';
import EnvironmentVariable from '@common/enums/environment-variable.enum';

interface IHolidayModalViewParams extends IOpenModalBaseParams<string> {
  holidayId: string;
}

type IImportHolidaysModalViewParams = IOpenModalBaseParams<string> & {
  regions?: IImportRegions;
};

export enum HolidaysTabModalName {
  CreateHoliday = 'CreateHoliday',
  UpdateHoliday = 'UpdateHoliday',
  ImportHolidays = 'ImportHolidays',
  ToggleHolidayStatus = 'ToggleHolidayStatus',
  DeleteHoliday = 'DeleteHoliday',
}

export interface IPublishHolidaysTabPublishParams extends IPublishBaseParams {
  metadata: {
    page?: number;
    filters: {
      policyId: string;
      selectedYear?: number;
    };
  };
}

type HolidaysTabModalViewResolversMapType = {
  [HolidaysTabModalName.CreateHoliday]: (
    params: IOpenModalBaseParams<string>,
  ) => View;
  [HolidaysTabModalName.UpdateHoliday]: (
    params: IHolidayModalViewParams,
  ) => Promise<View>;
  [HolidaysTabModalName.ToggleHolidayStatus]: (
    params: IHolidayModalViewParams,
  ) => Promise<View>;
  [HolidaysTabModalName.ImportHolidays]: (
    params: IImportHolidaysModalViewParams,
  ) => View;
  [HolidaysTabModalName.DeleteHoliday]: (
    params: IHolidayModalViewParams,
  ) => Promise<View>;
};

@Injectable()
export class HolidaysTabService extends BaseTabService<
  HolidaysTabModalViewResolversMapType,
  IPublishHolidaysTabPublishParams
> {
  public constructor(
    private readonly holidaysService: HolidaysService,
    private readonly vacationPoliciesService: VacationPoliciesService,
    private readonly holidaysTabViewService: HolidaysTabView,
    private readonly holidayModalView: HolidayModalView,
    private readonly importHolidaysModalView: ImportHolidaysModalView,
    private readonly confirmationModalView: ConfirmationModalView,
    private readonly config: ConfigService,
  ) {
    super(TabId.Holidays, {
      [HolidaysTabModalName.CreateHoliday]: (params) =>
        this.getCreateHolidayModalView(params),
      [HolidaysTabModalName.UpdateHoliday]: (params) =>
        this.getUpdateHolidayModalView(params),
      [HolidaysTabModalName.ImportHolidays]: (params) =>
        this.getImportHolidaysModalView(params),
      [HolidaysTabModalName.ToggleHolidayStatus]: (params) =>
        this.getToggleStatusModalView(params),
      [HolidaysTabModalName.DeleteHoliday]: (params) =>
        this.getDeleteHolidayModalView(params),
    });
  }

  public async getTabView({
    user,
    metadata,
  }: IPublishHolidaysTabPublishParams) {
    const {
      filters: { policyId, selectedYear: chosenYear },
    } = metadata;
    // The select stores the option's text: "2026".
    const selectedYear = Number(chosenYear) || new Date().getFullYear();

    const [countryHolidays, companyHolidays, policy, years] = await Promise.all(
      [
        this.holidaysService.search({
          filters: {
            slackTeamId: user.slack_team_id,
            year: selectedYear,
            vacationPolicyId: policyId,
            isCompanyCustom: false,
          },
          page: metadata.page,
          orderBy: ['date:asc'],
        }),
        this.holidaysService.findMany({
          slackTeamId: user.slack_team_id,
          year: selectedYear,
          vacationPolicyId: policyId,
          isCompanyCustom: true,
        }),
        this.vacationPoliciesService.findOneWithValidation({
          id: policyId,
          slackTeamId: user.slack_team_id,
        }),
        this.holidaysService.findYears(user.slack_team_id, policyId),
      ],
    );

    return this.holidaysTabViewService.getView(
      {
        userId: user.slack_id,
        userRole: user.role,
        countryHolidays,
        companyHolidays,
        policyName: policy.name,
        policyId,
        selectedYear,
        // Next year's holidays are often imported in December.
        years: yearOptions(years, new Date().getFullYear(), [
          new Date().getFullYear() + 1,
          selectedYear,
        ]),
      },
      {
        ...metadata,
        filters: {
          ...metadata.filters,
          selectedYear,
        },
      },
    );
  }

  private getImportHolidaysModalView({
    errorMessage,
    pageMetadata,
    regions,
  }: IImportHolidaysModalViewParams) {
    const parsedPageMetadata = jsonParse<IHolidaysTabMetadata>(pageMetadata);

    if (!parsedPageMetadata) {
      throw new Error('Invalid page metadata');
    }

    return this.importHolidaysModalView.getView(
      { errorMessage, year: parsedPageMetadata.filters.selectedYear },
      { pageMetadata, regions },
    );
  }

  private getCreateHolidayModalView({
    errorMessage,
    pageMetadata,
  }: IOpenModalBaseParams<string>) {
    const parsedPageMetadata = jsonParse<IHolidaysTabMetadata>(pageMetadata);

    if (!parsedPageMetadata) {
      throw new Error('Invalid page metadata');
    }

    const initialDate = new Date();
    initialDate.setFullYear(parsedPageMetadata.filters.selectedYear);

    return this.holidayModalView.getView(
      {
        errorMessage,
        initialDate: getDateOnly(initialDate),
      },
      {
        pageMetadata,
      },
    );
  }

  private async getUpdateHolidayModalView({
    holidayId,
    user,
    pageMetadata,
    errorMessage,
  }: IHolidayModalViewParams) {
    const holiday = await this.holidaysService.findOneWithValidation({
      slackTeamId: user.slack_team_id,
      id: holidayId,
    });

    return this.holidayModalView.getView(
      {
        errorMessage,
        holiday,
      },
      {
        pageMetadata,
        id: holidayId,
      },
    );
  }

  private async getToggleStatusModalView({
    holidayId,
    user,
    errorMessage,
    pageMetadata,
  }: IHolidayModalViewParams) {
    const holiday = await this.holidaysService.findOneWithValidation({
      id: holidayId,
      slackTeamId: user.slack_team_id,
    });

    return this.confirmationModalView.getView(
      {
        callbackId: ViewCallbackId.ToggleHolidayStatus,
        title: `${holiday.is_disabled ? 'Activate' : 'Deactivate'} Holiday`,
        message: `Are you sure you want to ${holiday.is_disabled ? 'activate' : 'deactivate'} the holiday *${escapeMrkdwn(holiday.name)}*?`,
        errorMessage,
      },
      {
        id: holiday.id,
        pageMetadata,
      },
    );
  }

  private async getDeleteHolidayModalView({
    holidayId,
    user,
    errorMessage,
    pageMetadata,
  }: IHolidayModalViewParams) {
    const holiday = await this.holidaysService.findOneWithValidation({
      id: holidayId,
      slackTeamId: user.slack_team_id,
    });

    return this.confirmationModalView.getView(
      {
        callbackId: ViewCallbackId.DeleteHoliday,
        title: 'Delete Holiday',
        message: `Are you sure you want to delete the holiday *${escapeMrkdwn(holiday.name)}*? This action cannot be undone.`,
        errorMessage,
      },
      {
        id: holiday.id,
        pageMetadata,
      },
    );
  }
}
