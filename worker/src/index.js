/**
 * QueQue update endpoint (Cloudflare Worker + D1).
 *
 * GET /v1/latest          The npm registry's `latest` document for qq, trimmed to
 *                         { version, engines }. Each request adds 1 to today's row for the
 *                         caller's version, OS and install method, read from the User-Agent
 *                         `qq/<version> (<platform>; <method>[; new])`. qq asks at most once a
 *                         day per install, so n per day ~ daily active installs. `; new` marks a
 *                         machine's first check ever and adds 1 to `installs`; upgrades keep
 *                         qq's cache, so they never count as installs. No IP, no id, no headers
 *                         other than the User-Agent are read or stored.
 * GET /v1/badge/installs  shields.io endpoint JSON: all-time installs (first checks).
 * GET /v1/badge/active    shields.io endpoint JSON: average daily active installs over the
 *                         last 7 complete UTC days.
 * GET /v1/badge/versions  shields.io endpoint JSON: share of active installs on the latest version.
 * GET /v1/stats?days=N    Aggregate rows per day, version, OS and method (N <= 90). Requires
 *                         `Authorization: Bearer <STATS_TOKEN>` when the STATS_TOKEN secret is set.
 */

const PACKAGE = '@k-leumas/queque-cli';
const REGISTRY_LATEST = `https://registry.npmjs.org/${PACKAGE}/latest`;
const UA_RE =
  /^qq\/(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]{1,32})?) \(([a-z0-9-]{1,16}); ([a-z0-9-]{1,16})(; new)?\)$/;
const PLATFORMS = new Set(['darwin', 'linux', 'win32', 'freebsd', 'openbsd', 'unknown']);
const METHODS = new Set([
  'brew',
  'npm',
  'pnpm',
  'volta',
  'nvm',
  'fnm',
  'nix',
  'marker',
  'windows-node',
  'unknown',
]);
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

function json(body, init = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { ...JSON_HEADERS, ...(init.headers ?? {}) },
  });
}

/** The caller as { version, os, method }, or null for anything that is not qq's own UA. */
export function parseUserAgent(ua) {
  const m = UA_RE.exec(ua ?? '');
  if (m === null) return null;
  const [, version, os, method, fresh] = m;
  return {
    version,
    os: PLATFORMS.has(os) ? os : 'unknown',
    method: METHODS.has(method) ? method : 'unknown',
    isNew: fresh !== undefined,
  };
}

async function latestFromRegistry(ctx) {
  const cache = caches.default;
  const key = new Request(REGISTRY_LATEST);
  const hit = await cache.match(key);
  if (hit) return hit.json();
  const res = await fetch(REGISTRY_LATEST, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`registry ${res.status}`);
  const doc = await res.json();
  const body = { version: doc.version, engines: doc.engines ?? null };
  ctx.waitUntil(
    cache.put(
      key,
      new Response(JSON.stringify(body), {
        headers: { ...JSON_HEADERS, 'cache-control': 'max-age=600' },
      }),
    ),
  );
  return body;
}

function record(env, caller) {
  const day = new Date().toISOString().slice(0, 10);
  return env.DB.prepare(
    `INSERT INTO daily (day, version, os, method, n, installs) VALUES (?1, ?2, ?3, ?4, 1, ?5)
     ON CONFLICT (day, version, os, method) DO UPDATE SET n = n + 1, installs = installs + ?5`,
  )
    .bind(day, caller.version, caller.os, caller.method, caller.isNew ? 1 : 0)
    .run();
}

function daysAgo(n) {
  return new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
}

function badge(label, message, color, maxAge = 3600) {
  return json(
    { schemaVersion: 1, label, message, color, cacheSeconds: maxAge },
    { headers: { 'cache-control': `public, max-age=${maxAge}` } },
  );
}

function formatCount(n) {
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

async function activeBadge(env) {
  const row = await env.DB.prepare(
    'SELECT COALESCE(SUM(n), 0) AS total FROM daily WHERE day >= ?1 AND day < ?2',
  )
    .bind(daysAgo(7), daysAgo(0))
    .first();
  const avg = Math.round((row?.total ?? 0) / 7);
  return badge('daily active installs', formatCount(avg), 'd75f00');
}

async function installsBadge(env) {
  const row = await env.DB.prepare('SELECT COALESCE(SUM(installs), 0) AS total FROM daily').first();
  return badge('installs', formatCount(row?.total ?? 0), 'd75f00');
}

async function versionsBadge(env, ctx) {
  const { version: latest } = await latestFromRegistry(ctx);
  const rows = await env.DB.prepare(
    'SELECT version, SUM(n) AS n FROM daily WHERE day >= ?1 GROUP BY version',
  )
    .bind(daysAgo(7))
    .all();
  const total = rows.results.reduce((sum, r) => sum + r.n, 0);
  const onLatest = rows.results.find((r) => r.version === latest)?.n ?? 0;
  const pct = total === 0 ? 0 : Math.round((onLatest / total) * 100);
  return badge(`on ${latest}`, `${pct}%`, pct >= 50 ? '2ea043' : 'd75f00');
}

async function stats(request, env, url) {
  if (env.STATS_TOKEN) {
    const auth = request.headers.get('authorization') ?? '';
    if (auth !== `Bearer ${env.STATS_TOKEN}`)
      return json({ error: 'unauthorized' }, { status: 401 });
  }
  const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 30, 1), 90);
  const rows = await env.DB.prepare(
    'SELECT day, version, os, method, n, installs FROM daily WHERE day >= ?1 ORDER BY day, version',
  )
    .bind(daysAgo(days))
    .all();
  return json({ days, rows: rows.results });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== 'GET') return json({ error: 'method not allowed' }, { status: 405 });
    try {
      switch (url.pathname) {
        case '/v1/latest': {
          const body = await latestFromRegistry(ctx);
          const caller = parseUserAgent(request.headers.get('user-agent'));
          if (caller !== null) ctx.waitUntil(record(env, caller).catch(() => undefined));
          return json(body, { headers: { 'cache-control': 'no-store' } });
        }
        case '/v1/badge/active':
          return await activeBadge(env);
        case '/v1/badge/installs':
          return await installsBadge(env);
        case '/v1/badge/versions':
          return await versionsBadge(env, ctx);
        case '/v1/stats':
          return await stats(request, env, url);
        default:
          return json({ error: 'not found' }, { status: 404 });
      }
    } catch {
      // qq falls back to the registry on any non-200, so failing loudly here is safe.
      return json({ error: 'unavailable' }, { status: 502 });
    }
  },
};
