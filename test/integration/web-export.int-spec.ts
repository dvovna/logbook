import { once } from 'events';
import http from 'http';
import { AddressInfo } from 'net';
import { unzipSync } from 'fflate';
import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import {
  IReceiptsArchiveLimits,
  RECEIPTS_ARCHIVE_LIMITS,
} from '@modules/receipts/constants/receipts-archive';
import {
  IWorkspaceExportLimits,
  WORKSPACE_EXPORT_LIMITS,
} from 'src/workspace-export/constants/workspace-export-limits';
import { WorkspaceExportService } from 'src/workspace-export/services/workspace-export.service';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { seedReceipt, seedReimbursement } from './support/receipts';
import { APP_ORIGIN, signedIn, WebClient } from './support/web-client';

const DATA = '/app/export/data';

describe('The export on the web', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let admin: Tables<'users'>;
  let client: WebClient;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    admin = await workspace.addUser({ role: UserRole.Admin, name: 'Ada' });
    client = await signedIn(t, workspace, admin);
  });

  afterEach(() => jest.restoreAllMocks());

  // A download that stays open: what it got so far, and how it ended.
  const openDownload = async () => {
    const { port } = t.app.getHttpServer().address() as AddressInfo;
    const req = http.request({
      port,
      host: '127.0.0.1',
      method: 'POST',
      path: DATA,
      headers: { cookie: client.cookieHeader, origin: APP_ORIGIN },
    });

    req.on('error', () => undefined);
    req.end();

    const [res] = (await once(req, 'response')) as [http.IncomingMessage];

    // Cut off, it fails with "aborted": that is what the tests look at.
    res.on('error', () => undefined);

    const closed = new Promise<void>((resolve) => res.on('close', resolve));

    expect(res.statusCode).toBe(200);

    return { req, res, closed };
  };

  // Makes the export write one piece, then wait.
  const holdExport = () => {
    let goOn!: (error?: Error) => void;
    const held = new Promise<void>((resolve, reject) => {
      goOn = (error) => (error ? reject(error) : resolve());
    });

    held.catch(() => undefined);
    jest
      .spyOn(t.app.get(WorkspaceExportService), 'write')
      .mockImplementationOnce(async (_id, sink) => {
        await sink(Buffer.from('PK'));
        await held;
        await sink(Buffer.from('more'));

        return { files: [] };
      });

    return goOn;
  };

  it('downloads everything, however big for Slack', async () => {
    const limits = t.app.get<IWorkspaceExportLimits>(WORKSPACE_EXPORT_LIMITS);
    const { maxDmBytes } = limits;

    limits.maxDmBytes = 10;

    try {
      const response = await client.download(DATA);
      const files = unzipSync(response.body as Buffer);

      expect(response.status).toBe(200);
      expect(response.headers).toMatchObject({
        'content-type': 'application/zip',
        'content-disposition':
          'attachment; filename="logbook-export-2026-06-17.zip"',
        'cache-control': 'no-store',
      });
      expect(Object.keys(files)).toHaveLength(16);
      expect(Buffer.from(files['people.csv']).toString()).toContain('Ada');
    } finally {
      limits.maxDmBytes = maxDmBytes;
    }
  });

  it('offers receipt files in parts, each a download', async () => {
    const limits = t.app.get<IReceiptsArchiveLimits>(RECEIPTS_ARCHIVE_LIMITS);
    const original = { ...limits };
    const reimbursement = await seedReimbursement(t, workspace);

    for (let i = 0; i < 2; i++) {
      await seedReceipt(t, workspace, admin, {
        reimbursement,
        month: '2026-05-01',
        amountCents: 100,
        content: Buffer.alloc(600, i),
      });
    }

    Object.assign(limits, { partBytes: 1024, maxParts: 1 });

    try {
      const plain = await client.get('/app/export');
      const prepared = await client.get('/app/export?receipts=yes');

      expect(plain.text).not.toContain('/app/export/receipts/1');
      expect(prepared.text).toContain('action="/app/export/receipts/1"');
      expect(prepared.text).toContain('action="/app/export/receipts/2"');

      const part = await client.download('/app/export/receipts/2');

      expect(part.headers['content-disposition']).toBe(
        'attachment; filename="logbook-receipts-2-of-2.zip"',
      );
      expect(Object.keys(unzipSync(part.body as Buffer))).toHaveLength(1);

      for (const wrong of ['0', '3', 'x', '1.5']) {
        expect(
          (await client.post(`/app/export/receipts/${wrong}`)).status,
        ).toBe(404);
      }
    } finally {
      Object.assign(limits, original);
    }
  });

  it('says so when there are no receipt files', async () => {
    expect((await client.get('/app/export?receipts=yes')).text).toContain(
      'There are no receipt files',
    );
  });

  it.each([UserRole.HR, UserRole.Finance, UserRole.Manager, UserRole.Member])(
    'is refused to the role %s',
    async (role) => {
      const other = await signedIn(
        t,
        workspace,
        await workspace.addUser({ role }),
      );

      expect((await other.get('/app/export')).status).toBe(403);
      expect((await other.post(DATA)).status).toBe(403);
      expect((await other.post('/app/export/receipts/1')).status).toBe(403);
      expect((await other.get('/app/account')).text).not.toContain(
        '/app/export',
      );
    },
  );

  it('starts from the app’s own page only', async () => {
    expect(
      (await client.post(DATA, {}, { origin: 'https://evil.test' })).status,
    ).toBe(403);
    expect((await client.get(DATA)).status).toBe(404);
  });

  it('does not keep another workspace waiting', async () => {
    const other = await t.createWorkspace();
    const theirs = await signedIn(
      t,
      other,
      await other.addUser({ role: UserRole.Admin }),
    );
    const goOn = holdExport();
    const { req, closed } = await openDownload();

    jest.restoreAllMocks();
    expect((await theirs.post(DATA)).status).toBe(200);
    expect((await client.post(DATA)).status).toBe(409);

    req.destroy();
    await closed;
    goOn();
  });

  it('makes one at a time, and frees the place of one that was left', async () => {
    const goOn = holdExport();
    const { req, closed } = await openDownload();

    const busy = await client.post(DATA);

    expect(busy.status).toBe(409);
    expect(busy.text).toContain(
      'Another export is being made. Try again in a minute.',
    );

    // The person closes the tab.
    req.destroy();
    await closed;
    goOn();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect((await client.download(DATA)).status).toBe(200);
  });

  it('cuts a download off when it fails, so that it doesn’t look whole', async () => {
    const goOn = holdExport();
    const { res, closed } = await openDownload();

    res.resume();
    goOn(new Error('connection lost'));
    await closed;

    expect(res.complete).toBe(false);
    expect((await client.download(DATA)).status).toBe(200);
  });
});
