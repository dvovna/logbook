import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { pathOf } from '@common/logging/pino-http.options';
import { reportError } from '@common/errors/error-reporter';

// Express's body parser says with `status` what is wrong with a request (too
// big, malformed): the caller's mistake too.
const asHttpException = (error: unknown): unknown => {
  const { status, expose } = (error ?? {}) as {
    status?: unknown;
    expose?: unknown;
  };

  return !(error instanceof HttpException) &&
    expose === true &&
    typeof status === 'number' &&
    status >= 400 &&
    status < 500
    ? new HttpException((error as Error).message, status)
    : error;
};

// Every error a request ends with comes here, and only here is it logged:
// once, with the stack it was thrown with.
@Catch()
export class GlobalExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionsFilter.name);

  public catch(thrown: unknown, host: ArgumentsHost) {
    const exception = asHttpException(thrown);
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const path = pathOf(ctx.getRequest<Request>().url);
    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const isClientError = isHttpException && status < 500;
    const error =
      exception instanceof Error ? exception : new Error(String(exception));
    const details = isHttpException
      ? JSON.stringify(exception.getResponse())
      : error.message;

    // A bad signature or an unknown user is the caller's mistake, not a bug:
    // no stack for those.
    if (isClientError) {
      this.logger.warn(`${status} ${details} | Path: ${path}`);
    } else {
      this.logger.error(`${status} ${details} | Path: ${path}`, error.stack);
      reportError(error, { path, status });
    }

    // The answer went out already (Slack is answered before slow work).
    if (response.headersSent) {
      return;
    }

    // The caller learns a client error's own message; anything else may name
    // tables, queries or data, so it stays in the log.
    this.answer(response, {
      status,
      path,
      message: isClientError ? error.message : 'Internal server error',
    });
  }

  protected answer(
    response: Response,
    {
      status,
      path,
      message,
    }: { status: number; path?: string; message: string },
  ) {
    response.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      path,
      error: message,
    });
  }
}
