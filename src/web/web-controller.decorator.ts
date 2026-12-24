import {
  applyDecorators,
  Controller,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { SessionGuard } from 'src/web/sessions/session.guard';
import { WebExceptionsFilter } from 'src/web/web-exceptions.filter';
import { WebEnabledGuard } from 'src/web/web.guards';

// Pages anyone may open, signed in or not.
export const PublicPages = (path: string) =>
  applyDecorators(
    Controller(path),
    UseGuards(WebEnabledGuard),
    UseFilters(WebExceptionsFilter),
  );

// Pages of the person signed in, who is in `req.user`.
export const Pages = (path: string) =>
  applyDecorators(
    Controller(path),
    UseGuards(WebEnabledGuard, SessionGuard),
    UseFilters(WebExceptionsFilter),
  );
