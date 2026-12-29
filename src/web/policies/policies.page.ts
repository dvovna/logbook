import pluralize from 'pluralize';
import { formatDay } from '@common/utils/date.utils';
import { formatDays } from '@common/utils/format-days';
import { COUNTRIES } from '@modules/holidays/constants/countries';
import IHolidayViewModel from '@modules/holidays/types/holiday.interface';
import { Accrual } from '@modules/vacation-policies/enums/accrual.enum';
import IVacationPolicyViewModel from '@modules/vacation-policies/types/vacation-policy.interface';
import { formError } from 'src/web/pages/form';
import { html } from 'src/web/pages/html';
import {
  addressOf,
  ISort,
  sorted,
  sortHeaders,
  sortParam,
} from 'src/web/pages/sort';
import { leave } from 'src/web/pages/panel';

// As typed.
export interface IPolicyForm {
  name: string;
  vacation_days: string;
  working_days: string;
  bonus_days: string;
  carryover_days: string;
  accrual: string;
}

export const POLICY_COLUMNS = [
  'name',
  'calendar',
  'working',
  'bonus',
  'carryover',
] as const;

// Null: by name.
export type PoliciesSort = ISort<(typeof POLICY_COLUMNS)[number]> | null;

// `path`: after /app/policies. The order stays while a panel is open over the
// list, and after it.
export const policiesAddress = (
  sort: PoliciesSort,
  path = '',
  query: Record<string, string | number> = {},
) => addressOf(`/app/policies${path}`, { ...query, sort: sortParam(sort) });

export const policiesPage = (
  policies: IVacationPolicyViewModel[],
  companyPolicyId: string | null,
  sort: PoliciesSort,
) => {
  const header = sortHeaders(
    sort ?? { column: 'name', descending: false },
    (each) => addressOf('/app/policies', { sort: each }),
  );
  const isNumber = true;

  return html`${
    policies.length
      ? html`<div
            class="scroll"
            tabindex="0"
            role="region"
            aria-label="Policies"
          >
            <table class="list">
              <thead>
                <tr>
                  ${header('name', 'Policy')}
                  ${header('calendar', 'Calendar days', { isNumber })}
                  ${header('working', 'Working days', { isNumber })}
                  ${header('bonus', 'Bonus days', { isNumber })}
                  ${header('carryover', 'Carry over', { isNumber })}
                  <th scope="col">Holidays</th>
                </tr>
              </thead>
              <tbody>
                ${sorted(policies, sort, {
                  name: ({ name }) => name,
                  calendar: (policy) => policy.vacation_days,
                  working: (policy) => policy.working_days,
                  bonus: (policy) => policy.bonus_days,
                  carryover: (policy) => policy.carryover_days,
                }).map(
                  (policy) =>
                    html`<tr>
                      <th scope="row">
                        <a href="${policiesAddress(sort, `/${policy.id}`)}"
                          >${policy.name}</a
                        >
                      </th>
                      <td class="number">
                        ${formatDays(policy.vacation_days)}
                      </td>
                      <td class="number">${formatDays(policy.working_days)}</td>
                      <td class="number">${formatDays(policy.bonus_days)}</td>
                      <td class="number">
                        ${formatDays(policy.carryover_days)}
                      </td>
                      <td>
                        <a
                          href="${policiesAddress(sort, `/${policy.id}/holidays`)}"
                          aria-label="Holidays of ${policy.name}"
                          >Holidays</a
                        >
                      </td>
                    </tr>`,
                )}
              </tbody>
            </table>
          </div>
          <h2>The company's policy</h2>
          <form method="post" action="/app/policies/company" class="stack">
            <label for="policy"
              >For everyone whose team has none of its own</label
            >
            <select id="policy" name="policy">
              ${policies.map(
                ({ id, name }) =>
                  html`<option
                    value="${id}"
                    ${id === companyPolicyId && html`selected`}
                  >
                    ${name}
                  </option>`,
              )}
              <option value="" ${!companyPolicyId && html`selected`}>
                None: nothing limits their days
              </option>
            </select>
            <div><button class="button">Save</button></div>
          </form>`
      : html`<p>No policies yet: nothing limits people's days.</p>`
  }`;
};

const days = (field: keyof IPolicyForm, label: string, form: IPolicyForm) =>
  html`<label for="${field}">${label}</label>
    <input
      id="${field}"
      name="${field}"
      type="number"
      min="0"
      required
      value="${form[field]}"
    />`;

export const policyPage = (
  policy: IVacationPolicyViewModel | null,
  form: IPolicyForm,
  error: string | null,
  sort: PoliciesSort,
) =>
  html`${formError(error)}
    <form
      method="post"
      action="${policiesAddress(sort, `/${policy?.id ?? 'new'}`)}"
      class="stack"
    >
      <label for="name">Name</label>
      <input id="name" name="name" required value="${form.name}" />
      ${days('vacation_days', 'Annual leave a year, in calendar days', form)}
      ${days('working_days', 'Working days among them', form)}
      ${days('bonus_days', 'Bonus days a year', form)}
      ${days('carryover_days', 'Most days carried over into the next year', form)}
      <label for="accrual">How the days come</label>
      <select id="accrual" name="accrual">
        <option value="${Accrual.Yearly}">All at the start of the year</option>
        <option
          value="${Accrual.Monthly}"
          ${form.accrual === Accrual.Monthly && html`selected`}
        >
          A twelfth each month
        </option>
      </select>
      <div class="actions">
        <button class="button">${policy ? 'Save' : 'Create'}</button>
        ${
          policy &&
          html`<a href="${policiesAddress(sort, `/${policy.id}/holidays`)}"
            >Holidays</a
          >`
        }
        ${leave(policiesAddress(sort))}
      </div>
    </form>`;

export interface IHolidayImport {
  country: string;
  // Null: the calendar of the country wasn't asked for yet.
  regions: string[] | null;
}

export const holidaysPage = ({
  policy,
  year,
  years,
  holidays,
  toImport,
  sort,
  error,
}: {
  policy: IVacationPolicyViewModel;
  year: number;
  years: number[];
  holidays: IHolidayViewModel[];
  toImport: IHolidayImport;
  sort: PoliciesSort;
  error: string | null;
}) => {
  const itsPath = `/${policy.id}/holidays`;
  const path = policiesAddress(sort, itsPath);
  const yearAt = (each: number) =>
    policiesAddress(sort, itsPath, { year: each });
  const country = COUNTRIES.find(({ code }) => code === toImport.country);

  return html`${formError(error)}
    <nav aria-label="Years" class="actions years">
      ${years.map(
        (each) =>
          html`<a
            href="${yearAt(each)}"
            ${each === year && html`aria-current="page"`}
            >${each}</a
          >`,
      )}
    </nav>
    ${
      holidays.length
        ? html`<p>
              ${pluralize('holiday', holidays.length, true)} in ${year}. They
              don't count as working days off.
            </p>
            <ul class="rows">
              ${holidays.map(
                ({ date, name, is_disabled }) =>
                  html`<li>
                    <span
                      >${formatDay(date)}: ${name}
                      ${is_disabled && html`<small>turned off</small>`}</span
                    >
                  </li>`,
              )}
            </ul>`
        : html`<p>No holidays in ${year} yet.</p>`
    }
    <h2>Public holidays of a country</h2>
    ${
      country && toImport.regions
        ? html`<form method="post" action="${path}" class="stack">
            <input type="hidden" name="year" value="${year}" />
            <input type="hidden" name="country" value="${country.code}" />
            <p>
              ${country.name}, ${year}. Those imported before for the year are
              replaced; your company's own days stay.
            </p>
            ${
              toImport.regions.length > 0 &&
              html`<label for="region">With the holidays of a region</label>
                <select id="region" name="region">
                  <option value="">Only the whole country's</option>
                  ${toImport.regions.map(
                    (region) =>
                      html`<option value="${region}">${region}</option>`,
                  )}
                </select>`
            }
            <div class="actions">
              <button class="button">Import</button>
              <a href="${yearAt(year)}">Another country</a>
            </div>
          </form>`
        : html`<form
            method="get"
            action="/app/policies${itsPath}"
            class="filter"
          >
            ${sort && html`<input type="hidden" name="sort" value="${sortParam(sort)}" />`}
            <input type="hidden" name="year" value="${year}" />
            <label for="country">Country</label>
            <select id="country" name="country">
              ${COUNTRIES.map(
                ({ code, name }) =>
                  html`<option value="${code}">${name}</option>`,
              )}
            </select>
            <button class="button button--quiet">Next</button>
          </form>`
    }
    <p>
      <a href="${policiesAddress(sort, `/${policy.id}`)}">The policy</a>
    </p>`;
};
