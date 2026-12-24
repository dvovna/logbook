import { Get, Req } from '@nestjs/common';
import { Request } from 'express';
import { WebAddressService } from '@common/services/web-address.service';
import VacationPoliciesService from '@modules/vacation-policies/services/vacation-policies.service';
import { FrameService } from 'src/web/pages/frame.service';
import { page } from 'src/web/pages/layout';
import { setupPage } from 'src/web/setup/setup.page';
import { Pages } from 'src/web/web-controller.decorator';
import { PeopleAdminGuard } from 'src/web/web.guards';
import { SetupProgressService } from 'src/workspace-setup/services/setup-progress.service';

// What to do first, in a workspace without Slack (/app leads here until it is
// done).
@Pages('app/setup', PeopleAdminGuard)
export class SetupController {
  public constructor(
    private readonly setupProgress: SetupProgressService,
    private readonly frame: FrameService,
    private readonly policiesService: VacationPoliciesService,
    private readonly address: WebAddressService,
  ) {}

  @Get()
  public async show(@Req() req: Request): Promise<string> {
    const user = req.user!;
    const [features, policies] = await Promise.all([
      this.frame.read(user),
      this.policiesService.findMany({ slackTeamId: user.slack_team_id }),
    ]);

    return page({
      title: 'What to do first',
      user,
      features,
      body: setupPage(
        await this.setupProgress.get(user, Promise.resolve(features)),
        this.address.signInUrl(),
        policies.length > 0,
      ),
    });
  }
}
