import { NextFunction, Request, Response } from 'express';
import { WebAddressService } from '@common/services/web-address.service';
import { webLoadMiddleware } from 'src/web/web-load.middleware';
import { INestApplication } from '@nestjs/common';
import { Logger as PinoLogger } from 'nestjs-pino';
import { slackBodyParserMiddleware } from '@common/middlewares/slack-body-parser.middleware';
import { GlobalExceptionsFilter } from '@common/filters/global-exceptions.filter';
import { initErrorReporting } from '@common/errors/error-reporter';
import { BackgroundWorkShutdownService } from '@common/services/background-work-shutdown.service';

// For every answer. The web's pages add their own (WebEnabledGuard).
const securityHeaders = (origin: string) => {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    // Half a year of HTTPS only, for this host: its other names may be
    // somebody else's.
    ...(origin.startsWith('https:')
      ? { 'Strict-Transport-Security': 'max-age=15552000' }
      : {}),
  };

  return (_req: Request, res: Response, next: NextFunction) => {
    res.set(headers).removeHeader('X-Powered-By');
    next();
  };
};

// Everything main.ts sets up on top of AppModule. The integration tests build
// the app through this too, so they run the same pipeline as production.
export function configureApp(app: INestApplication) {
  // Before any other middleware: once the app shuts down it refuses new
  // requests, and it waits for the ones in flight.
  app.use(app.get(BackgroundWorkShutdownService).trackRequests);
  app.use(securityHeaders(app.get(WebAddressService).origin));
  app.use('/app', webLoadMiddleware());
  app.useLogger(app.get(PinoLogger));
  // The env is loaded and validated by now (ConfigModule in AppModule).
  initErrorReporting();

  // The one place a request's error is logged and turned into an answer.
  app.useGlobalFilters(new GlobalExceptionsFilter());

  app.use('/api/slack', slackBodyParserMiddleware());

  return app;
}
