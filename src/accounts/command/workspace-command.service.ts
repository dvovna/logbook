import { Injectable } from '@nestjs/common';
import { TransactionService } from 'src/database/transaction.service';
import { WorkspaceCommandRepository } from 'src/accounts/command/workspace-command.repository';

// Years of a big workspace's time take a while.
const DELETE_TIMEOUT_SECONDS = 600;

@Injectable()
export class WorkspaceCommandService {
  public constructor(
    private readonly repository: WorkspaceCommandRepository,
    private readonly transactions: TransactionService,
  ) {}

  public async makeAdmin(slackId: string, email: string): Promise<void> {
    const { id } = await this.find(slackId);

    const made = await this.transactions.transaction(() =>
      this.repository.makeAdmin(id, email),
    );

    if (!made) {
      throw new Error(`Nobody in this workspace has the email ${email}.`);
    }
  }

  // Whatever the workspace chose, connected to Slack or not.
  public async delete(slackId: string, name: string): Promise<void> {
    const workspace = await this.find(slackId);

    if (workspace.name !== name) {
      throw new Error(
        `Its name is "${workspace.name}". Pass --name with exactly that to delete it.`,
      );
    }

    await this.transactions.transaction(async () => {
      await this.transactions.allowLongStatements(DELETE_TIMEOUT_SECONDS);
      await this.repository.delete(workspace.id);
    });
  }

  private async find(slackId: string) {
    const workspace = await this.repository.find(slackId);

    if (!workspace) {
      throw new Error(`No workspace ${slackId} in this database.`);
    }

    return workspace;
  }
}
