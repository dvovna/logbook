import { ArgumentsHost, BadRequestException, Catch } from '@nestjs/common';
import { Response } from 'express';
import { isRefusal } from '@common/errors/refusals';
import { GlobalExceptionsFilter } from '@common/filters/global-exceptions.filter';
import { html } from 'src/web/pages/html';
import { messagePage } from 'src/web/pages/layout';
import { SignInNeededException } from 'src/web/sessions/session.guard';

// Errors of the web pages are pages too, logged as every other.
@Catch()
export class WebExceptionsFilter extends GlobalExceptionsFilter {
  public catch(exception: unknown, host: ArgumentsHost) {
    // Not an error: nobody is signed in, or no longer.
    if (exception instanceof SignInNeededException) {
      host.switchToHttp().getResponse<Response>().redirect(303, '/app/sign-in');

      return;
    }

    // What a form asked for is against a rule: its message is for the person.
    super.catch(
      isRefusal(exception)
        ? new BadRequestException(exception.message)
        : exception,
      host,
    );
  }

  protected answer(
    response: Response,
    { status, message }: { status: number; message: string },
  ) {
    const notFound = status === 404;

    response
      .status(status)
      .type('html')
      .send(
        messagePage({
          title: notFound ? 'There is no such page' : 'That didn’t work',
          body: html`<p>
              ${
                notFound
                  ? 'It may have moved, or the address is wrong.'
                  : status < 500
                    ? message
                    : 'Something went wrong on our side. Try again in a minute.'
              }
            </p>
            <p><a href="/app">Back to Logbook</a></p>`,
        }),
      );
  }
}
