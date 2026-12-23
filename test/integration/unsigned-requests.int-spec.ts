import { AddressInfo } from 'node:net';
import * as errorReporter from '@common/errors/error-reporter';
import { createTestApp, ITestApp } from './support/test-app';

// Anyone can send these: they are refused, and not reported as the app's
// errors.
describe('Requests without a signature', () => {
  let t: ITestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  it.each([
    ['/api/slack/interactions', 'null', 401],
    ['/api/slack/interactions', '{}', 401],
    ['/api/slack/interactions', '{"payload":"null"}', 403],
    ['/api/slack/options', 'null', 401],
    ['/api/slack/events', 'null', 403],
    ['/api/slack/events', '{bad', 400],
  ])('%s with %s gets %i', async (path, body, status) => {
    const reported = jest.spyOn(errorReporter, 'reportError');
    const { port } = t.app.getHttpServer().address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });

    expect(response.status).toBe(status);
    expect(reported).not.toHaveBeenCalled();
    reported.mockRestore();
  });
});
