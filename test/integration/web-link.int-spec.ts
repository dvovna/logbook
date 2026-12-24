import { WebAddressService } from '@common/services/web-address.service';
import { createTestApp, ITestApp } from './support/test-app';
import { openAppHomeTab } from './support/app-home';

describe('The way to the web from Home', () => {
  let t: ITestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  afterEach(() => jest.restoreAllMocks());

  const home = async () => {
    const workspace = await t.createWorkspace();
    const view = await openAppHomeTab(t, workspace, await workspace.addUser());

    return { workspace, view };
  };

  it('is a link that names the workspace', async () => {
    const { workspace, view } = await home();

    expect(JSON.stringify(view.blocks)).toContain(
      `<http://localhost/app/sign-in?team=${workspace.slackId}|Open on the web>`,
    );
  });

  it('is not there while the web is off', async () => {
    jest
      .spyOn(t.app.get(WebAddressService), 'enabled', 'get')
      .mockReturnValue(false);

    const { view } = await home();

    expect(JSON.stringify(view.blocks)).not.toContain('on the web');
  });
});
