import { z } from 'zod';

// Only Postgres and Slack have to be configured; the limits have defaults.
export const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  // The Postgres connection (Supabase: the session pooler on port 5432) for
  // the data and the job queue.
  DATABASE_URL: z.url(),
  // Connections the app's own pool may hold; pg-boss holds 3 more. Supabase's
  // session pooler allows only its "Pool Size" (15 on small plans) at once.
  DATABASE_POOL_SIZE: z.coerce.number().int().min(1).max(50).default(10),
  // How many jobs (messages, decisions, imports) run at once; the others wait
  // their turn, saved. Below DATABASE_POOL_SIZE, so that a burst of them
  // leaves connections to the clicks people wait on.
  JOBS_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(4),

  // Optional: only these Slack workspaces (T… IDs, comma-separated) may
  // install the app. Unset, any workspace that has the install link may.
  ALLOWED_SLACK_TEAM_IDS: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .regex(
        /^\s*[A-Z0-9]+(\s*,\s*[A-Z0-9]+)*\s*$/,
        'a comma-separated list of Slack workspace IDs, e.g. T0123ABCD,T0456EFGH',
      )
      .optional(),
  ),

  // Optional error tracking: unexpected errors go to this Sentry project.
  SENTRY_DSN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.url().optional(),
  ),
  SENTRY_ENVIRONMENT: z.string().optional(),

  SLACK_CLIENT_ID: z.string().min(1),
  SLACK_CLIENT_SECRET: z.string().min(1),
  SLACK_SIGN_IN_SECRET: z.string().min(1),
  SLACK_REDIRECT_URI: z.string().url(),

  // The web pages (/app) beside Slack, where people sign in with Slack. Off,
  // there are none. The Slack app needs their redirect URL (the manifest).
  WEB_ENABLED: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.stringbool().default(false),
  ),

  // Optional, with WEB_ENABLED: people also sign in with Google, by an OAuth
  // client of a Google Cloud project. Both or neither.
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),

  // Optional: whoever has a Google Workspace account may start a workspace
  // without Slack on this server.
  WEB_SIGN_UP: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.stringbool().default(false),
  ),

  // Optional: what the bot would tell people of a workspace without Slack goes
  // by email, e.g. smtps://user:password@smtp.example.com, from this address.
  SMTP_URL: z
    .string()
    .regex(/^(smtps?:\/\/.+)?$/, 'has to begin with smtp:// or smtps://')
    .optional(),
  MAIL_FROM: z.string().optional(),

  // Encrypts the bot tokens stored in slack_teams: 32 random bytes, base64
  // (`openssl rand -base64 32`). Losing it means reinstalling the app in
  // every workspace.
  SLACK_TOKEN_ENCRYPTION_KEY: z
    .string()
    .refine((key) => Buffer.from(key, 'base64').length === 32, {
      message: 'must be 32 bytes, base64-encoded (openssl rand -base64 32)',
    }),

  // How long an uninstalled workspace's data is kept, so that installing
  // again restores it; 0 deletes it at once.
  UNINSTALLED_DATA_RETENTION_DAYS: z.coerce.number().int().min(0).default(30),

  // How long the files of receipts are kept, counted from when the receipt
  // was accepted or rejected; the receipt itself stays.
  RECEIPT_FILE_RETENTION_DAYS: z.coerce.number().int().min(1).default(1095),

  // The range of years the year filters offer.
  MIN_YEAR: z.coerce.number().int().min(1900).default(2020),
  MAX_YEAR: z.coerce.number().int().max(2100).default(2035),

  // Per-user and per-workspace limits.
  MAX_REQUESTS_PER_USER: z.coerce.number().int().min(1).default(500),
  MAX_PENDING_REQUESTS_PER_USER: z.coerce.number().int().min(1).default(5),

  MAX_TEAMS_PER_SLACK_TEAM: z.coerce.number().int().min(1).default(10),
  MAX_CLIENTS_PER_SLACK_TEAM: z.coerce.number().int().min(1).default(10),
  MAX_PROJECTS_PER_SLACK_TEAM: z.coerce.number().int().min(1).default(10),
  MAX_POLICIES_PER_SLACK_TEAM: z.coerce.number().int().min(1).default(10),
  MAX_COMPANY_HOLIDAYS_PER_COMPANY_PER_YEAR: z.coerce
    .number()
    .int()
    .min(1)
    .default(5),
});

export type Env = z.infer<typeof envSchema>;
