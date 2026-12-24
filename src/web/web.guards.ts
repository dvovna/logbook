import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Type,
} from '@nestjs/common';
import { Request, Response } from 'express';
import {
  ADMIN_AND_HR_ROLES,
  MANAGER_ROLES,
  PROJECT_ROLES,
} from '@common/constants/role-groups';
import UserRole from '@common/enums/user-role.enum';
import { WebAddressService } from '@common/services/web-address.service';

const HEADERS = {
  // No script at all, nothing from another host, and no other site may show
  // the pages in a frame.
  'Content-Security-Policy': [
    "default-src 'none'",
    "style-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
  ].join('; '),
  // Not no-referrer: a form's POST then says `Origin: null`, which
  // SameOriginGuard can't tell from another site's.
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  // Nor does "Back" show a page after signing out.
  'Cache-Control': 'no-store',
};

// The first guard of every page: there is none while the web is off.
@Injectable()
export class WebEnabledGuard implements CanActivate {
  public constructor(private readonly address: WebAddressService) {}

  public canActivate(context: ExecutionContext): boolean {
    context.switchToHttp().getResponse<Response>().set(HEADERS);

    if (!this.address.enabled) {
      throw new NotFoundException();
    }

    return true;
  }
}

// A form is taken only from the app's own pages: browsers name the page's
// site in Origin with every POST.
@Injectable()
export class SameOriginGuard implements CanActivate {
  public constructor(private readonly address: WebAddressService) {}

  public canActivate(context: ExecutionContext): boolean {
    const { headers } = context.switchToHttp().getRequest<Request>();

    if (headers.origin !== this.address.origin) {
      throw new ForbiddenException('This form came from another site.');
    }

    return true;
  }
}

// A page for some roles only. What each may do there is checked with the act.
const onlyFor = (
  roles: readonly UserRole[],
  who: string,
): Type<CanActivate> => {
  @Injectable()
  class RolesGuard implements CanActivate {
    public canActivate(context: ExecutionContext): boolean {
      const { user } = context.switchToHttp().getRequest<Request>();

      if (!user || !roles.includes(user.role)) {
        throw new ForbiddenException(`Only ${who} may open this page.`);
      }

      return true;
    }
  }

  return RolesGuard;
};

// Whom requests and time can wait for.
export const ApproverGuard = onlyFor(MANAGER_ROLES, 'approvers');

export const AdminGuard = onlyFor([UserRole.Admin], 'an admin');

export const PeopleAdminGuard = onlyFor(ADMIN_AND_HR_ROLES, 'admins and HR');

export const ProjectsGuard = onlyFor(
  PROJECT_ROLES,
  'managers, HR, Finance and admins',
);
