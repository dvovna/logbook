export interface IDatabaseConnection {
  connectionString: string;
  ssl?: { rejectUnauthorized: boolean };
}

// A machine's own address, a private network's, or a name only a local
// network resolves (a Docker service, Fly's .internal).
const PRIVATE_HOST =
  /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[(::1|f[cd][0-9a-f]{2}:.*)\]$|[^.:]+$|.*\.(internal|local|localhost|flycast)$)/i;

export const isPrivateHost = (host: string) => PRIVATE_HOST.test(host);

// How to connect to `url`. node-postgres connects in plain text unless the
// URL says otherwise, and Supabase's connection string doesn't: across a
// network anyone on the way would read people's data. So a database on
// another network is reached over TLS, as libpq's sslmode=require does:
// encrypted, with the server's certificate not checked, since Supabase signs
// its own. A URL that names an sslmode keeps it (verify-full with
// sslrootcert checks the certificate, disable turns TLS off).
export const databaseConnection = (url: string): IDatabaseConnection => {
  const { hostname, searchParams } = new URL(url);

  if (
    ['sslmode', 'ssl'].some((name) => searchParams.has(name)) ||
    // A socket: the host is in the query, or there is none.
    !hostname ||
    isPrivateHost(hostname)
  ) {
    return { connectionString: url };
  }

  return { connectionString: url, ssl: { rejectUnauthorized: false } };
};
