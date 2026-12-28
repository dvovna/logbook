import pluralize from 'pluralize';
import VacationType from '@common/enums/vacation-type.enum';
import { MAX_COMMENT_LENGTH } from '@common/constants/text-limits';
import { VACATION_TYPE_LABELS } from 'src/labels/labels';
import { IVacationPeriodUsageData } from '@modules/vacation-requests/types/user-vacations-usage-info.interface';
import { formatDays } from '@common/utils/format-days';
import { annualLeft } from 'src/web/time-off/time-off.page';
import { formError } from 'src/web/pages/form';
import { Html, html } from 'src/web/pages/html';

export interface ITimeOffForm {
  from: string;
  to: string;
  type: string;
  comment: string;
}

// What is left of the days, in a line: the tiles are under the form.
const leftLine = ({ usage, limits }: IVacationPeriodUsageData) => {
  if (!limits) {
    return null;
  }

  const annual = usage[VacationType.AnnualLeave];
  const bonus = usage[VacationType.BonusDay];

  const { left, unit, also } = annualLeft(annual);

  return html`<p class="note">
    You have ${formatDays(left)} ${unit} ${pluralize('day', left)} of annual
    leave
    left${bonus.available > 0 && html` and ${formatDays(bonus.available)} bonus ${pluralize('day', bonus.available)}`}.
    ${also}
  </p>`;
};

// `cancel` closes the panel the form is in.
export const requestForm = (
  { from, to, type, comment }: ITimeOffForm,
  usage: IVacationPeriodUsageData,
  error: string | null,
  cancel: Html,
) =>
  html`${formError(error)} ${leftLine(usage)}
    <form method="post" action="/app/time-off/request" class="stack">
      <div class="pair">
        <div>
          <label for="from">First day</label>
          <input
            id="from"
            name="from"
            type="date"
            required
            autofocus
            value="${from}"
          />
        </div>
        <div>
          <label for="to">Last day</label>
          <input id="to" name="to" type="date" required value="${to}" />
        </div>
      </div>
      <label for="type">Type</label>
      <select id="type" name="type">
        ${Object.values(VacationType).map(
          (each) =>
            html`<option value="${each}" ${each === type && html`selected`}>
              ${VACATION_TYPE_LABELS[each].label}
            </option>`,
        )}
      </select>
      <label for="comment">Comment (needed for Other)</label>
      <textarea
        id="comment"
        name="comment"
        rows="3"
        maxlength="${MAX_COMMENT_LENGTH}"
      >
${comment}</textarea>
      <div class="actions">
        <button class="button">Send request</button>
        ${cancel}
      </div>
    </form>`;
