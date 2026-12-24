import { isPrivateHost } from 'src/database/connection';
import { envSchema } from 'src/env.schema';
import { EnvVars, ICheckResult } from 'src/checkup/check.types';

const REDIRECT_PATH = '/api/slack/oauth/redirect';
// Supabase's transaction pooler: no session state, so no advisory locks and
// no job queue.
const TRANSACTION_POOLER_PORT = '6543';

const urlOf = (value: string | undefined) => {
  try {
    return value ? new URL(value) : null;
  } catch {
    return null;
  }
};

// The host Slack reaches the app on, from the redirect URI: the one place
// the configuration names it.
export const appDomainOf = (env: EnvVars): string | null => {
  const url = urlOf(env.SLACK_REDIRECT_URI);

  return url && url.pathname === REDIRECT_PATH ? url.host : null;
};

// Whether WEB_ENABLED turns the web pages on; one the schema refuses is
// checkEnv's to name.
export const webEnabledIn = (env: EnvVars): boolean =>
  envSchema.shape.WEB_ENABLED.safeParse(env.WEB_ENABLED).data === true;

const isSet = (value: string | undefined) => !!value?.trim();

// Whether people can sign in with Google on this server.
export const googleOnIn = (env: EnvVars): boolean =>
  webEnabledIn(env) &&
  isSet(env.GOOGLE_CLIENT_ID) &&
  isSet(env.GOOGLE_CLIENT_SECRET);

// Variables that do nothing without another one.
const checkPairs = (env: EnvVars): ICheckResult[] => {
  const pairs = [
    ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
    ['SMTP_URL', 'MAIL_FROM'],
  ];
  const results = pairs
    .filter(([a, b]) => isSet(env[a]) !== isSet(env[b]))
    .map(([a, b]): ICheckResult => {
      const [present, absent] = isSet(env[a]) ? [a, b] : [b, a];

      return {
        name: absent,
        status: 'warn',
        detail: `is not set, so ${present} does nothing`,
        fix: `Set both ${a} and ${b}, or neither`,
      };
    });
  const signUp =
    envSchema.shape.WEB_SIGN_UP.safeParse(env.WEB_SIGN_UP).data === true;

  return signUp && !googleOnIn(env)
    ? [
        ...results,
        {
          name: 'WEB_SIGN_UP',
          status: 'warn',
          detail: 'does nothing without Google sign-in on the web',
          fix: 'Set WEB_ENABLED=true, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET too',
        },
      ]
    : results;
};

// The variables, by the schema the app itself starts with. A problem names
// the variable and what is wrong with it, never its value.
export const checkEnv = (env: EnvVars): ICheckResult[] => {
  const parsed = envSchema.safeParse(env);
  const results: ICheckResult[] = parsed.success
    ? [
        {
          name: 'Configuration',
          status: 'ok',
          detail: 'every required variable is set and well formed',
        },
      ]
    : parsed.error.issues.map((issue) => {
        const variable = String(issue.path[0]);

        return {
          name: variable,
          status: 'fail',
          detail:
            env[variable] === undefined || env[variable] === ''
              ? 'is not set'
              : issue.message,
          fix: `Set ${variable} in .env (the Configuration reference says what it takes)`,
        };
      });

  results.push(...checkPairs(env));

  const redirect = urlOf(env.SLACK_REDIRECT_URI);

  if (
    redirect &&
    (redirect.protocol !== 'https:' || redirect.pathname !== REDIRECT_PATH)
  ) {
    results.push({
      name: 'SLACK_REDIRECT_URI',
      status: 'fail',
      detail: `has to be https://<your-domain>${REDIRECT_PATH}`,
      fix: 'Set it to the domain Slack reaches Logbook on, with that path; `pnpm slack:app update --domain <domain>` writes it',
    });
  }

  const database = urlOf(env.DATABASE_URL);

  if (
    database?.searchParams.get('sslmode') === 'disable' &&
    !isPrivateHost(database.hostname)
  ) {
    results.push({
      name: 'DATABASE_URL',
      status: 'warn',
      detail:
        'turns TLS off (sslmode=disable) for a database on another network',
      fix: 'Take sslmode=disable out of it: people’s data crosses the network in plain text',
    });
  }

  if (database?.port === TRANSACTION_POOLER_PORT) {
    results.push({
      name: 'DATABASE_URL',
      status: 'fail',
      detail: `points at port ${TRANSACTION_POOLER_PORT}, Supabase's transaction pooler`,
      fix: 'Use the session pooler connection string (port 5432) from the project\'s "Connect" dialog',
    });
  }

  return results;
};
