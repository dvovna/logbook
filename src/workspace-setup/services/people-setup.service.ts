import { ForbiddenException, Injectable } from '@nestjs/common';
import { z } from 'zod';
import UserRole from '@common/enums/user-role.enum';
import { ValidationError } from '@common/errors/validation.error';
import { madeUpPersonId } from '@common/utils/made-up-ids';
import { WorkspaceFeaturesService } from '@modules/slack-teams/workspace-features.service';
import { UsersService } from '@modules/users/services/users.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { assertCanChangeUser } from '@modules/users/utils/admin-role.utils';
import { GoogleAccountsService } from 'src/accounts/google-accounts.service';
import { TransactionService } from 'src/database/transaction.service';

const MAX_PERSON_NAME_LENGTH = 100;

const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(
      MAX_PERSON_NAME_LENGTH,
      `Name must be at most ${MAX_PERSON_NAME_LENGTH} characters`,
    ),
  email: z.string().trim().pipe(z.email('This is not an email address.')),
});

export interface IPersonParams {
  // Slack's while it is connected, and left alone then.
  name: string;
  email: string;
  role: UserRole;
  teamId: string | null;
  // Not taken while time off is turned off.
  contractStartDate?: Date | null;
  carryoverDays?: number;
}

// People as admins and HR enter them. Without Slack that is how someone gets
// into Logbook at all.
@Injectable()
export class PeopleSetupService {
  public constructor(
    private readonly usersService: UsersService,
    private readonly featuresService: WorkspaceFeaturesService,
    private readonly googleAccounts: GoogleAccountsService,
    private readonly transactions: TransactionService,
  ) {}

  public async add(
    { name, email, ...profile }: IPersonParams,
    actor: IUserViewModel,
  ): Promise<IUserViewModel> {
    const slackTeamId = actor.slack_team_id;

    if (!(await this.isWithoutSlack(actor))) {
      throw new ValidationError(
        'While Slack is connected, people come from there on their own.',
      );
    }

    const checked = await this.checkedProfile({ name, email }, actor);

    // A Member in no team, then changed as anyone is: with every check of a
    // change, and whoever waits for a new approver told.
    return this.transactions.transaction(async () => {
      const person = await this.usersService.create({
        ...checked,
        slackTeamId,
        slackId: madeUpPersonId(),
        teamId: null,
        role: UserRole.Member,
      });

      return this.write(person as IUserViewModel, profile, actor);
    });
  }

  public async change(
    id: string,
    // What is left out stays as it is.
    changes: Partial<IPersonParams>,
    actor: IUserViewModel,
  ): Promise<IUserViewModel> {
    const { name, email, ...profile } = changes;
    const [person, withoutSlack] = await Promise.all([
      this.usersService.findOneWithValidation({
        id,
        slackTeamId: actor.slack_team_id,
        includeInactive: true,
      }),
      this.isWithoutSlack(actor),
    ]);

    if (!withoutSlack) {
      return this.write(person, profile, actor);
    }

    const changesEmail =
      email !== undefined &&
      email.trim().toLowerCase() !== person.email.toLowerCase();

    // Whoever has the address signs in as the person.
    if (changesEmail && actor.role !== UserRole.Admin) {
      throw new ForbiddenException(
        "Only an admin can change someone's email: it is what they sign in with.",
      );
    }

    const checked = changesEmail
      ? await this.checkedProfile({ name: name ?? person.name, email }, actor)
      : name === undefined
        ? {}
        : { name: parse(profileSchema.shape.name, name) };

    return this.transactions.transaction(async () => {
      // The account signed in with so far may be the wrong person's.
      if (changesEmail) {
        await this.googleAccounts.disconnect(person);
      }

      return this.write(person, { ...checked, ...profile }, actor);
    });
  }

  private async write(
    person: IUserViewModel,
    { contractStartDate, carryoverDays, ...rest }: Partial<IPersonParams>,
    actor: IUserViewModel,
  ): Promise<IUserViewModel> {
    assertCanChangeUser(actor, person, { role: rest.role });

    const { timeOff } = await this.featuresService.read(person.slack_team_id);

    const changed = await this.usersService.update(
      {
        id: person.id,
        slackTeamId: actor.slack_team_id,
        includeInactive: true,
      },
      { ...rest, ...(timeOff ? { contractStartDate, carryoverDays } : {}) },
      actor,
    );

    return changed!;
  }

  // Google says who someone is by their email, so it has to be of the
  // company's domains, and one person's.
  private async checkedProfile(
    profile: { name: string; email: string },
    actor: IUserViewModel,
  ) {
    const { name, email } = parse(profileSchema, profile);
    const [domains, people] = await Promise.all([
      this.googleAccounts.domainsOf(actor.slack_team_id),
      this.usersService.findMany({
        slackTeamId: actor.slack_team_id,
        includeInactive: true,
      }),
    ]);

    if (!domains.includes(email.split('@')[1].toLowerCase())) {
      throw new ValidationError(
        `They sign in with Google, so their email has to be at ${domains.join(' or ')}. An admin adds another domain in Settings.`,
      );
    }

    const same = people.find(
      (person) => person.email.toLowerCase() === email.toLowerCase(),
    );

    if (same) {
      throw new ValidationError(
        `${same.name || same.email} has this email already${same.is_active ? '' : ', and is deactivated: make them active again'}.`,
      );
    }

    return { name, email };
  }

  private async isWithoutSlack({ slack_team_id }: IUserViewModel) {
    return !!(await this.featuresService.read(slack_team_id)).withoutSlack;
  }
}

const parse = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw new ValidationError(result.error.issues[0].message);
  }

  return result.data;
};
