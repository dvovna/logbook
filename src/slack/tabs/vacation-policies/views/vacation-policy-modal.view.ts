import { MAX_POLICY_DAYS } from '@modules/vacation-policies/constants/policy-limits';
import { Injectable } from '@nestjs/common';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import BaseModalView, {
  IBaseModalViewParams,
} from '@modules/slack/common/views/base-modal.view';
import { AnyBlock } from '@slack/web-api';
import { Accrual } from '@modules/vacation-policies/enums/accrual.enum';
import { ACCRUAL_LABELS } from '@modules/slack/common/views/data/labels';

const accrualOptions = [Accrual.Yearly, Accrual.Monthly].map((accrual) => ({
  text: { type: 'plain_text' as const, text: ACCRUAL_LABELS[accrual] },
  value: accrual,
}));

export interface IVacationPolicyModalViewMetadata {
  id?: string | null;
  pageMetadata: string;
}

interface IGetViewParams extends IBaseModalViewParams {
  initialData?: {
    id: string;
    name: string;
    vacation_days: number;
    working_days: number;
    bonus_days: number;
    carryover_days: number;
    accrual: Accrual;
  };
}

@Injectable()
export class VacationPolicyModalView extends BaseModalView<
  IGetViewParams,
  IVacationPolicyModalViewMetadata
> {
  protected defaultCallbackId = ViewCallbackId.VacationPolicyFormSubmit;

  protected getTitleText({ initialData }: IGetViewParams): string {
    return initialData ? 'Edit Policy' : 'Create Policy';
  }

  public getViewBlocks({
    initialData,
    errorMessage,
  }: IGetViewParams): AnyBlock[] {
    return [
      {
        type: 'input',
        block_id: 'name_block',
        element: {
          type: 'plain_text_input',
          action_id: 'name',
          initial_value: initialData?.name ?? '',
        },
        label: {
          type: 'plain_text',
          text: 'Policy Name',
        },
      },
      {
        type: 'input',
        block_id: 'vacation_days_block',
        element: {
          type: 'number_input',
          action_id: 'vacation_days',
          is_decimal_allowed: false,
          min_value: '0',
          max_value: String(MAX_POLICY_DAYS),
          initial_value: initialData?.vacation_days?.toString() ?? '26',
        },
        label: {
          type: 'plain_text',
          text: 'Vacation Days (Calendar)',
        },
        hint: {
          type: 'plain_text',
          text: 'Annual leave per year in calendar days: every day of a request counts, weekends too.',
        },
      },
      {
        type: 'input',
        block_id: 'working_days_block',
        element: {
          type: 'number_input',
          action_id: 'working_days',
          is_decimal_allowed: false,
          min_value: '0',
          max_value: String(MAX_POLICY_DAYS),
          initial_value: initialData?.working_days?.toString() ?? '20',
        },
        label: {
          type: 'plain_text',
          text: 'Vacation Days (Working)',
        },
        hint: {
          type: 'plain_text',
          text: "The same leave in working days: weekends and this policy's enabled holidays don't count. A request has to fit both limits.",
        },
      },
      {
        type: 'input',
        block_id: 'bonus_days_block',
        element: {
          type: 'number_input',
          action_id: 'bonus_days',
          is_decimal_allowed: false,
          min_value: '0',
          max_value: String(MAX_POLICY_DAYS),
          initial_value: initialData?.bonus_days?.toString() ?? '5',
        },
        label: {
          type: 'plain_text',
          text: 'Bonus Days',
        },
        hint: {
          type: 'plain_text',
          text: "Days off on top of annual leave, in working days: weekends and this policy's enabled holidays don't count.",
        },
      },
      {
        type: 'input',
        block_id: 'carryover_days_block',
        optional: true,
        element: {
          type: 'number_input',
          action_id: 'carryover_days',
          is_decimal_allowed: false,
          min_value: '0',
          max_value: String(MAX_POLICY_DAYS),
          initial_value: initialData?.carryover_days?.toString() || '0',
        },
        label: {
          type: 'plain_text',
          text: 'Max Carryover Days (from previous period)',
        },
      },
      {
        type: 'input',
        block_id: 'accrual_block',
        element: {
          type: 'radio_buttons',
          action_id: 'accrual',
          options: accrualOptions,
          initial_option: accrualOptions.find(
            ({ value }) => value === (initialData?.accrual ?? Accrual.Yearly),
          ),
        },
        label: { type: 'plain_text', text: 'Annual leave is given' },
      },
      ...(errorMessage ? [this.getGeneralErrorBlock(errorMessage)] : []),
    ];
  }
}
