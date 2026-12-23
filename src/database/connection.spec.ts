import { createServer } from 'node:net';
import { Client } from 'pg';
import { databaseConnection } from 'src/database/connection';

const url = (host: string, query = '') =>
  `postgresql://user:password@${host}:5432/postgres${query}`;

describe('databaseConnection', () => {
  it.each(['aws-1-us-east-1.pooler.supabase.com', '203.0.113.7', '172.32.0.1'])(
    'reaches %s over TLS',
    (host) => {
      expect(databaseConnection(url(host))).toEqual({
        connectionString: url(host),
        ssl: { rejectUnauthorized: false },
      });
    },
  );

  it.each([
    'localhost',
    '127.0.0.1',
    '[::1]',
    'postgres',
    '10.0.0.5',
    '172.18.0.2',
    '192.168.1.4',
    'db.internal',
  ])('leaves %s, on its own network, as it is', (host) => {
    expect(databaseConnection(url(host))).toEqual({
      connectionString: url(host),
    });
  });

  it.each(['?sslmode=disable', '?sslmode=verify-full', '?ssl=true'])(
    'keeps what the URL says: %s',
    (query) => {
      const connectionString = url('db.example.com', query);

      expect(databaseConnection(connectionString)).toEqual({
        connectionString,
      });
    },
  );

  // What node-postgres does with it: an SSLRequest is the first it sends.
  it('makes node-postgres ask for TLS before anything else', async () => {
    const SSL_REQUEST = 80877103;
    let first: Buffer | undefined;
    const server = createServer((socket) => {
      socket.on('error', () => undefined);
      socket.once('data', (data: Buffer) => {
        first = data;
        socket.destroy();
      });
    });

    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const { port } = server.address() as { port: number };
    const { ssl } = databaseConnection(url('db.example.com'));
    const client = new Client({
      connectionString: `postgresql://user:password@127.0.0.1:${port}/postgres`,
      ssl,
    });

    client.on('error', () => undefined);
    await expect(client.connect()).rejects.toThrow();
    await new Promise((resolve) => server.close(resolve));

    expect(first?.readInt32BE(4)).toBe(SSL_REQUEST);
  });
});
