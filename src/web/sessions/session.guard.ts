import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { readCookie } from '@common/utils/cookies';
import {
  clearSessionCookie,
  SESSION_COOKIE,
} from 'src/web/sessions/session-cookie';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';

// Sent to the sign-in page (WebExceptionsFilter).
export class SignInNeededException extends UnauthorizedException {}

// Puts the person whose session it is into req.user.
@Injectable()
export class SessionGuard implements CanActivate {
  public constructor(private readonly sessions: WebSessionsService) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const token = readCookie(req, SESSION_COOKIE);
    const user = token ? await this.sessions.find(token) : null;

    if (!user) {
      clearSessionCookie(http.getResponse<Response>());

      throw new SignInNeededException();
    }

    req.user = user;

    return true;
  }
}
