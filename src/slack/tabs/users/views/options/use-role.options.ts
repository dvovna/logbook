import UserRole from '@common/enums/user-role.enum';
import { ROLE_DISPLAY_NAME } from 'src/labels/labels';
import { IOption } from '@common/types/option.interface';

// From the most rights to the fewest.
export const ROLE_OPTIONS: IOption[] = [
  UserRole.Admin,
  UserRole.HR,
  UserRole.Manager,
  UserRole.Finance,
  UserRole.Member,
].map((role) => ({ name: ROLE_DISPLAY_NAME[role], id: role }));
