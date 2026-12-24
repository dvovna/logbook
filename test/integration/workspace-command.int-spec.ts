import { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import UserRole from '@common/enums/user-role.enum';
import { WorkspaceCommandModule } from 'src/accounts/command/workspace-command.module';
import { WorkspaceCommandService } from 'src/accounts/command/workspace-command.service';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';

// `node dist/workspace.js`: for whoever runs the server, when a workspace has
// no admin left.
describe('Workspace command', () => {
  let t: ITestApp;
  let context: INestApplicationContext;
  let command: WorkspaceCommandService;
  let workspace: TestWorkspace;

  beforeAll(async () => {
    t = await createTestApp();
    context = await NestFactory.createApplicationContext(
      WorkspaceCommandModule,
      { logger: false },
    );
    command = context.get(WorkspaceCommandService);
  });

  afterAll(async () => {
    await context.close();
    await t.close();
  });

  beforeEach(async () => {
    workspace = await t.createWorkspace();
  });

  const name = async () =>
    (
      await t.db
        .selectFrom('slack_teams')
        .select('name')
        .where('id', '=', workspace.id)
        .executeTakeFirst()
    )?.name;

  it('makes someone an admin, active again', async () => {
    const ann = await workspace.addUser({
      email: 'Ann@acme.test',
      is_active: false,
    });

    await command.makeAdmin(workspace.slackId, 'ann@acme.test');

    expect(await workspace.row('users', ann.id)).toMatchObject({
      role: UserRole.Admin,
      is_active: true,
    });
  });

  it('says whom it doesn’t know', async () => {
    await expect(command.makeAdmin('T0NOBODY', 'a@b.c')).rejects.toThrow(
      'No workspace T0NOBODY in this database.',
    );
    await expect(
      command.makeAdmin(workspace.slackId, 'nobody@acme.test'),
    ).rejects.toThrow(
      'Nobody in this workspace has the email nobody@acme.test.',
    );
  });

  it('deletes a workspace by its name, one that keeps its data too', async () => {
    await workspace.keepWithoutSlack();

    await expect(command.delete(workspace.slackId, 'Other')).rejects.toThrow(
      `Its name is "${await name()}". Pass --name with exactly that to delete it.`,
    );
    expect(await name()).toBeDefined();

    await command.delete(workspace.slackId, (await name())!);
    expect(await name()).toBeUndefined();
  });
});
