import { PlainTextOption } from '@slack/web-api';
import { COUNTRIES } from '@modules/holidays/constants/countries';

export const COUNTRY_OPTIONS: PlainTextOption[] = COUNTRIES.map(
  ({ code, flag, name }) => ({
    text: { type: 'plain_text', text: `${flag} ${name}` },
    value: code,
  }),
);
