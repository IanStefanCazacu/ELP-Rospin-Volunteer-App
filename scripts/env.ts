// Loads .env (if present) and exposes the parsed database settings used by the scripts.
try { process.loadEnvFile(); } catch { /* use the real environment */ }

export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}. Copy .env.example to .env (see README).`);
  return v;
}

export interface DbUrlParts { url: URL; user: string; password: string; database: string }

export function parseDbUrl(name: string): DbUrlParts {
  const url = new URL(requireEnv(name));
  return {
    url,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
  };
}

/** Same server/credentials, different database name. */
export function withDatabase(url: URL, database: string): string {
  const u = new URL(url.toString());
  u.pathname = `/${database}`;
  return u.toString();
}

export const IDENT = /^[a-z_][a-z0-9_]{0,62}$/;
export function assertIdent(kind: string, v: string): string {
  if (!IDENT.test(v)) throw new Error(`${kind} "${v}" must match ${IDENT}`);
  return v;
}
