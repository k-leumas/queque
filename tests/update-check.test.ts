import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  detectInstall,
  type InstallDetectDeps,
  type InstallInfo,
} from '../src/shared/install-detect.js';
import { MODAL_MAX_COLUMNS } from '../src/shared/instant-frame-spec.js';
import {
  DEFAULT_UPDATE_NOTIFY,
  loadQqConfig,
  resetQqConfigCache,
  type UpdateNotify,
} from '../src/shared/qq-config.js';
import {
  compareVersions,
  createUpdateChecker,
  fetchLatestRelease,
  formatUpdateHint,
  isNewerVersion,
  nodeBelowFloor,
  nodeFloor,
  RELEASES_URL,
  readUpdateCache,
  readUpdateHint,
  shouldShowUpdate,
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_ENDPOINT_URL,
  UPDATE_REGISTRY_URL,
  type UpdateCache,
  type UpdateStatus,
  updateCacheDir,
  updateCheckBlockedBy,
  updateUserAgent,
  writeUpdateCache,
} from '../src/shared/update-check.js';

const HOUR = 60 * 60 * 1000;
const NOW = Date.parse('2026-11-17T12:00:00.000Z');
const BREW: InstallInfo = {
  method: 'brew',
  upgradeCommand: 'brew upgrade queque',
  packaged: false,
};
const UNKNOWN: InstallInfo = { method: 'unknown', upgradeCommand: null, packaged: false };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function available(install: InstallInfo, latest = '0.11.0'): UpdateStatus {
  return { state: 'available', current: '0.10.5', latest, nodeTooOld: null, install };
}

describe('updateCheckBlockedBy', () => {
  it('blocks on QQ_NO_UPDATE_CHECK=1', () => {
    expect(updateCheckBlockedBy({ QQ_NO_UPDATE_CHECK: '1' }, true)).toBe('QQ_NO_UPDATE_CHECK');
  });

  it.each(['', '0', 'false'])('does not block on QQ_NO_UPDATE_CHECK=%j', (value) => {
    expect(updateCheckBlockedBy({ QQ_NO_UPDATE_CHECK: value }, true)).toBeNull();
  });

  it('blocks on CI=true and not on CI=0', () => {
    expect(updateCheckBlockedBy({ CI: 'true' }, true)).toBe('CI');
    expect(updateCheckBlockedBy({ CI: '0' }, true)).toBeNull();
  });

  it('blocks when stdout is not a terminal', () => {
    expect(updateCheckBlockedBy({}, false)).toBe('not a terminal');
    expect(updateCheckBlockedBy({}, true)).toBeNull();
  });

  it('checks QQ_NO_UPDATE_CHECK, then CI, then the terminal', () => {
    expect(updateCheckBlockedBy({ QQ_NO_UPDATE_CHECK: '1', CI: '1' }, false)).toBe(
      'QQ_NO_UPDATE_CHECK',
    );
    expect(updateCheckBlockedBy({ CI: '1' }, false)).toBe('CI');
  });
});

describe('compareVersions / isNewerVersion', () => {
  it('compares numerically, not lexically', () => {
    expect(isNewerVersion('0.11.0', '0.10.5')).toBe(true);
    expect(isNewerVersion('0.10.10', '0.10.9')).toBe(true);
    expect(isNewerVersion('0.10.9', '0.10.10')).toBe(false);
  });

  it('ranks a release above its prereleases and orders prerelease numbers', () => {
    expect(isNewerVersion('1.0.0', '1.0.0-beta.2')).toBe(true);
    expect(isNewerVersion('1.0.0-beta.10', '1.0.0-beta.9')).toBe(true);
    expect(compareVersions('1.0.0-alpha', '1.0.0-alpha.1')).toBe(-1);
    expect(compareVersions('1.0.0-1', '1.0.0-alpha')).toBe(-1);
  });

  it('treats equal versions and non-semver input as not newer', () => {
    expect(isNewerVersion('0.10.5', '0.10.5')).toBe(false);
    expect(compareVersions('0.10.5', '0.10.5')).toBe(0);
    expect(isNewerVersion('banana', '0.10.5')).toBe(false);
    expect(isNewerVersion('0.11.0', 'v0.10.5')).toBe(false);
    expect(compareVersions('1.0', '1.0.0')).toBeNull();
  });
});

describe('nodeFloor / nodeBelowFloor', () => {
  it.each([
    ['>=24', '24'],
    ['>= 22.12.0', '22.12.0'],
    ['^20.19 || >=22.12', '20.19'],
    ['24.x', '24'],
  ])('nodeFloor(%j) is %j', (range, floor) => {
    expect(nodeFloor(range)).toBe(floor);
  });

  it.each(['*', 'banana', '>=24 <27', ''])('nodeFloor(%j) is null', (range) => {
    expect(nodeFloor(range)).toBeNull();
  });

  it('compares the running Node with the floor', () => {
    expect(nodeBelowFloor('26', '24.14.1')).toBe(true);
    expect(nodeBelowFloor('24', '24.0.0')).toBe(false);
    expect(nodeBelowFloor('22.12', '22.5.0')).toBe(true);
    expect(nodeBelowFloor('22.12', '23.0.0')).toBe(false);
  });
});

const ENDPOINT = 'https://qq.example.test/v1/latest';

describe('updateUserAgent', () => {
  it('names only version, platform and install method', () => {
    expect(updateUserAgent('0.12.6', 'darwin', 'brew')).toBe('qq/0.12.6 (darwin; brew)');
    expect(updateUserAgent('1.0.0-rc.1', 'linux', 'windows-node')).toBe(
      'qq/1.0.0-rc.1 (linux; windows-node)',
    );
  });

  it('replaces anything outside the allow list', () => {
    expect(updateUserAgent('x;y', 'Darwin OS', 'a/b')).toBe('qq/0.0.0 (unknown; unknown)');
  });

  it('adds `; new` only for a first check', () => {
    expect(updateUserAgent('0.12.6', 'linux', 'npm', true)).toBe('qq/0.12.6 (linux; npm; new)');
    expect(updateUserAgent('0.12.6', 'linux', 'npm', false)).toBe('qq/0.12.6 (linux; npm)');
  });
});

describe('UPDATE_ENDPOINT_URL', () => {
  it('is empty or an https /v1/latest URL', () => {
    if (UPDATE_ENDPOINT_URL !== '') {
      const url = new URL(UPDATE_ENDPOINT_URL);
      expect(url.protocol).toBe('https:');
      expect(url.pathname).toBe('/v1/latest');
    }
  });
});

describe('fetchLatestRelease with an endpoint', () => {
  const endpoint = { url: ENDPOINT, userAgent: 'qq/0.12.6 (darwin; brew)' };

  it('asks the endpoint first, with the User-Agent and nothing else', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse({ version: '0.13.0' }));
    await expect(fetchLatestRelease(fetchImpl, 1500, endpoint)).resolves.toEqual({
      latest: '0.13.0',
      enginesNode: null,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe(ENDPOINT);
    expect(init?.headers).toEqual({
      accept: 'application/json',
      'user-agent': 'qq/0.12.6 (darwin; brew)',
    });
  });

  it('falls back to the registry, without the User-Agent, when the endpoint fails', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input) =>
      input === ENDPOINT
        ? jsonResponse({ error: 'down' }, 503)
        : jsonResponse({ version: '0.13.0', engines: { node: '>=24' } }),
    );
    await expect(fetchLatestRelease(fetchImpl, 1500, endpoint)).resolves.toEqual({
      latest: '0.13.0',
      enginesNode: '>=24',
    });
    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual([ENDPOINT, UPDATE_REGISTRY_URL]);
    expect(fetchImpl.mock.calls[1]?.[1]?.headers).toEqual({ accept: 'application/json' });
  });

  it('falls back when the endpoint rejects or answers garbage', async () => {
    const rejecting = vi.fn<typeof fetch>(async (input) => {
      if (input === ENDPOINT) throw new Error('offline');
      return jsonResponse({ version: '0.13.0' });
    });
    await expect(fetchLatestRelease(rejecting, 1500, endpoint)).resolves.toMatchObject({
      latest: '0.13.0',
    });
    const garbage = vi.fn<typeof fetch>(async (input) =>
      input === ENDPOINT ? jsonResponse({ version: 'nope' }) : jsonResponse({ version: '0.13.0' }),
    );
    await expect(fetchLatestRelease(garbage, 1500, endpoint)).resolves.toMatchObject({
      latest: '0.13.0',
    });
  });
});

describe('fetchLatestRelease', () => {
  it('reads version and engines.node from the registry', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      jsonResponse({ version: '0.11.0', engines: { node: '>=24' } }),
    );
    await expect(fetchLatestRelease(fetchImpl, 1500)).resolves.toEqual({
      latest: '0.11.0',
      enginesNode: '>=24',
    });
    expect(fetchImpl).toHaveBeenCalledWith(UPDATE_REGISTRY_URL, expect.any(Object));
  });

  it('reports a null enginesNode when engines is missing or invalid', async () => {
    await expect(
      fetchLatestRelease(async () => jsonResponse({ version: '0.11.0' }), 1500),
    ).resolves.toEqual({ latest: '0.11.0', enginesNode: null });
    await expect(
      fetchLatestRelease(
        async () => jsonResponse({ version: '0.11.0', engines: { node: '>=24\u001b[2J' } }),
        1500,
      ),
    ).resolves.toEqual({ latest: '0.11.0', enginesNode: null });
  });

  it('returns null for a non-200 reply', async () => {
    await expect(
      fetchLatestRelease(async () => jsonResponse({ version: '0.11.0' }, 500), 1500),
    ).resolves.toBeNull();
  });

  it('returns null for a version that is not plain semver', async () => {
    await expect(
      fetchLatestRelease(async () => jsonResponse({ version: 'x\u001b[2J' }), 1500),
    ).resolves.toBeNull();
    await expect(
      fetchLatestRelease(async () => jsonResponse({ version: `1.0.0-${'a'.repeat(64)}` }), 1500),
    ).resolves.toBeNull();
  });

  it('returns null when fetch rejects', async () => {
    await expect(
      fetchLatestRelease(async () => {
        throw new TypeError('fetch failed');
      }, 1500),
    ).resolves.toBeNull();
  });

  it('honours the timeout signal', async () => {
    const neverSettles: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const started = Date.now();
    await expect(fetchLatestRelease(neverSettles, 20)).resolves.toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe('update cache', () => {
  let tmp: string;
  let cacheFile: string;
  const sample: UpdateCache = {
    version: 2,
    checkedAt: NOW,
    latest: '0.11.0',
    enginesNode: '>=24',
    hint: null,
  };

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qq-update-'));
    cacheFile = path.join(tmp, 'queque', 'update-check.json');
  });

  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('reads null for a missing, corrupt or wrongly shaped file', () => {
    expect(readUpdateCache(cacheFile)).toBeNull();
    fs.mkdirSync(path.dirname(cacheFile), { mode: 0o700 });
    fs.writeFileSync(cacheFile, '{not json');
    expect(readUpdateCache(cacheFile)).toBeNull();
    fs.writeFileSync(cacheFile, JSON.stringify({ ...sample, extra: 1 }));
    expect(readUpdateCache(cacheFile)).toBeNull();
    fs.writeFileSync(cacheFile, JSON.stringify({ ...sample, latest: 'x\u001b[2J' }));
    expect(readUpdateCache(cacheFile)).toBeNull();
  });

  it('round-trips with a 0600 file in a 0700 dir', () => {
    expect(writeUpdateCache(cacheFile, sample)).toBe(true);
    expect(readUpdateCache(cacheFile)).toEqual(sample);
    expect(fs.statSync(cacheFile).mode & 0o777).toBe(0o600);
    expect(fs.statSync(path.dirname(cacheFile)).mode & 0o777).toBe(0o700);
  });

  it('refuses a group-writable cache dir', () => {
    expect(writeUpdateCache(cacheFile, sample)).toBe(true);
    fs.chmodSync(path.dirname(cacheFile), 0o770);
    expect(readUpdateCache(cacheFile)).toBeNull();
    expect(writeUpdateCache(cacheFile, sample)).toBe(false);
  });

  it('uses ~/.cache/queque on every platform and an absolute XDG_CACHE_HOME only', () => {
    expect(updateCacheDir({ env: {}, platform: 'darwin', homeDir: '/Users/u' })).toBe(
      '/Users/u/.cache/queque',
    );
    expect(updateCacheDir({ env: {}, platform: 'linux', homeDir: '/home/u' })).toBe(
      '/home/u/.cache/queque',
    );
    expect(
      updateCacheDir({ env: { XDG_CACHE_HOME: '/x' }, platform: 'linux', homeDir: '/home/u' }),
    ).toBe('/x/queque');
    expect(
      updateCacheDir({ env: { XDG_CACHE_HOME: 'rel' }, platform: 'linux', homeDir: '/home/u' }),
    ).toBe('/home/u/.cache/queque');
  });
});

describe('createUpdateChecker', () => {
  let tmp: string;
  let cacheFile: string;
  let now: number;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qq-checker-'));
    cacheFile = path.join(tmp, 'queque', 'update-check.json');
    now = NOW;
  });

  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  function makeChecker(
    options: {
      env?: NodeJS.ProcessEnv;
      fetchImpl?: typeof fetch;
      install?: InstallInfo;
      nodeVersion?: string;
      endpointUrl?: string;
    } = {},
  ) {
    const fetchImpl =
      options.fetchImpl ??
      vi.fn<typeof fetch>(async () =>
        jsonResponse({ version: '0.11.0', engines: { node: '>=24' } }),
      );
    const detect = vi.fn(async () => options.install ?? BREW);
    const checker = createUpdateChecker({
      env: options.env ?? {},
      cacheFile,
      fetchImpl,
      now: () => now,
      currentVersion: '0.10.5',
      nodeVersion: options.nodeVersion ?? '24.14.1',
      detectInstall: detect,
      fetchTimeoutMs: 50,
      endpointUrl: options.endpointUrl ?? '',
      platform: 'darwin',
    });
    return { checker, fetchImpl, detect };
  }

  function seed(cache: Partial<UpdateCache>): void {
    expect(
      writeUpdateCache(cacheFile, {
        version: 2,
        checkedAt: now,
        latest: '0.11.0',
        enginesNode: null,
        hint: null,
        ...cache,
      }),
    ).toBe(true);
  }

  const LINE = 'qq update available · brew upgrade queque';

  function take(
    env: NodeJS.ProcessEnv = {},
    isTTY = true,
    currentVersion = '0.10.5',
    notify: UpdateNotify = DEFAULT_UPDATE_NOTIFY,
  ) {
    return readUpdateHint({ env, isTTY, cacheFile, currentVersion, notify });
  }

  it('marks the first check on a machine as new (no update cache yet)', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse({ version: '0.11.0' }));
    const { checker } = makeChecker({ fetchImpl, endpointUrl: ENDPOINT });
    await checker.prepare();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(ENDPOINT);
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({
      'user-agent': 'qq/0.10.5 (darwin; brew; new)',
    });
  });

  it('does not mark later checks or upgrades as new (the cache survives upgrades)', async () => {
    seed({ checkedAt: now - 2 * UPDATE_CHECK_INTERVAL_MS, latest: '0.10.5' });
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse({ version: '0.11.0' }));
    const { checker } = makeChecker({ fetchImpl, endpointUrl: ENDPOINT });
    await checker.prepare();
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({
      'user-agent': 'qq/0.10.5 (darwin; brew)',
    });
  });

  it('skips the endpoint and asks the registry when DO_NOT_TRACK is set', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse({ version: '0.11.0' }));
    const { checker } = makeChecker({
      fetchImpl,
      endpointUrl: ENDPOINT,
      env: { DO_NOT_TRACK: '1' },
    });
    await checker.prepare();
    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual([UPDATE_REGISTRY_URL]);
  });
  it('hides a patch release under minor, shows it under all, and shows nothing under off', () => {
    seed({ latest: '0.10.6', hint: LINE });
    expect(take({}, true, '0.10.5', 'minor')).toBeNull();
    expect(take({}, true, '0.10.5', 'all')).toBe(LINE);
    expect(take({}, true, '0.10.5', 'off')).toBeNull();
  });

  it('shows a new minor or major release under minor', () => {
    seed({ latest: '0.11.0', hint: LINE });
    expect(take({}, true, '0.10.5', 'minor')).toBe(LINE);
    seed({ latest: '1.0.0', hint: LINE });
    expect(take({}, true, '0.10.5', 'minor')).toBe(LINE);
  });

  it('treats a prerelease of the running minor as a patch release', () => {
    seed({ latest: '0.10.6-beta.1', hint: LINE });
    expect(take({}, true, '0.10.5', 'minor')).toBeNull();
    expect(take({}, true, '0.10.5', 'all')).toBe(LINE);
  });

  it('off returns before the cache read, even for a new major', () => {
    seed({ latest: '1.0.0', hint: LINE });
    const parse = vi.spyOn(JSON, 'parse');
    expect(take({}, true, '0.10.5', 'off')).toBeNull();
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(take({}, true, '0.10.5', 'minor')).toBe(LINE);
  });

  it('filters on the read side: the daemon still prepares a patch line, and all shows it', async () => {
    seed({ latest: '0.10.6' });
    const { checker, fetchImpl } = makeChecker();
    await checker.prepare();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(readUpdateCache(cacheFile)?.hint).toBe(LINE);
    expect(take({}, true, '0.10.5', 'minor')).toBeNull();
    expect(take({}, true, '0.10.5', 'all')).toBe(LINE);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('prepare() fetches once without a cache and stores the line for the next ??', async () => {
    const { checker, fetchImpl } = makeChecker();
    await Promise.all([checker.prepare(), checker.prepare()]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(readUpdateCache(cacheFile)).toMatchObject({
      checkedAt: NOW,
      latest: '0.11.0',
      enginesNode: '>=24',
      hint: LINE,
    });
  });

  it('the line waits for the next ??: nothing before prepare(), then on it', async () => {
    expect(take()).toBeNull();
    await makeChecker().checker.prepare();
    expect(take()).toBe(LINE);
  });

  it('shows the line on every ?? until the user upgrades, and reading changes nothing', async () => {
    await makeChecker().checker.prepare();
    const before = fs.readFileSync(cacheFile, 'utf8');
    for (let i = 0; i < 5; i++) {
      expect(take()).toBe(LINE);
    }
    expect(fs.readFileSync(cacheFile, 'utf8')).toBe(before);
  });

  it('never shows a stale line once this qq is at the cached latest (just upgraded)', async () => {
    await makeChecker().checker.prepare();
    expect(take({}, true, '0.11.0')).toBeNull();
    expect(take({}, true, '0.12.0')).toBeNull();
  });

  it('does not fetch with a fresh cache and fetches once with a 24 h old one', async () => {
    seed({ checkedAt: now - HOUR, latest: '0.10.5' });
    const fresh = makeChecker();
    await fresh.checker.prepare();
    expect(fresh.fetchImpl).not.toHaveBeenCalled();

    seed({ checkedAt: now - UPDATE_CHECK_INTERVAL_MS, latest: '0.10.5' });
    const stale = makeChecker();
    await stale.checker.prepare();
    expect(readUpdateCache(cacheFile)?.checkedAt).toBe(NOW);
    expect(stale.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('stays silent offline and keeps the previous latest', async () => {
    seed({ checkedAt: now - 25 * HOUR, latest: '0.10.5', enginesNode: '>=24' });
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed');
    });
    const { checker } = makeChecker({ fetchImpl });
    await expect(checker.prepare()).resolves.toBeUndefined();
    expect(readUpdateCache(cacheFile)).toMatchObject({
      checkedAt: NOW,
      latest: '0.10.5',
      enginesNode: '>=24',
      hint: null,
    });
    await checker.prepare();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each([{ QQ_NO_UPDATE_CHECK: '1' }, { CI: '1' }])(
    'never fetches or shows with %j',
    async (env) => {
      seed({ checkedAt: now - 25 * HOUR, hint: LINE });
      const { checker, fetchImpl } = makeChecker({ env });
      await checker.prepare();
      expect(fetchImpl).not.toHaveBeenCalled();
      expect(take(env)).toBeNull();
    },
  );

  it('never shows outside a terminal', async () => {
    seed({ hint: LINE });
    expect(take({}, false)).toBeNull();
  });

  it('runs detectInstall once for the checker lifetime', async () => {
    seed({});
    const { checker, detect } = makeChecker();
    await checker.prepare();
    await checker.prepare();
    expect(detect).toHaveBeenCalledTimes(1);
  });

  it('stores no line when the latest equals the running version', async () => {
    seed({ latest: '0.10.5' });
    await makeChecker().checker.prepare();
    expect(readUpdateCache(cacheFile)?.hint).toBeNull();
  });

  it('stores no line when the latest release needs a newer Node (qq doctor says so)', async () => {
    seed({ enginesNode: '>=26' });
    await makeChecker().checker.prepare();
    expect(readUpdateCache(cacheFile)?.hint).toBeNull();
  });

  it('rejects a cached line with terminal control characters', () => {
    seed({});
    const raw = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    fs.writeFileSync(cacheFile, JSON.stringify({ ...raw, hint: 'x\u001b[2J' }));
    expect(readUpdateCache(cacheFile)).toBeNull();
  });

  it('status() reports blocked, unknown, current and available', async () => {
    const blocked = makeChecker({ env: { QQ_NO_UPDATE_CHECK: '1' } });
    await expect(blocked.checker.status({ isTTY: true, refresh: true })).resolves.toEqual({
      state: 'blocked',
      reason: 'QQ_NO_UPDATE_CHECK',
    });
    const offline = makeChecker({
      fetchImpl: async () => {
        throw new TypeError('fetch failed');
      },
    });
    await expect(offline.checker.status({ isTTY: true, refresh: false })).resolves.toEqual({
      state: 'unknown',
    });
    await expect(makeChecker().checker.status({ isTTY: false, refresh: true })).resolves.toEqual({
      state: 'blocked',
      reason: 'not a terminal',
    });

    const refreshing = makeChecker();
    await expect(refreshing.checker.status({ isTTY: true, refresh: true })).resolves.toEqual({
      state: 'available',
      current: '0.10.5',
      latest: '0.11.0',
      nodeTooOld: null,
      install: BREW,
    });

    seed({ latest: '0.10.5' });
    await expect(makeChecker().checker.status({ isTTY: true, refresh: true })).resolves.toEqual({
      state: 'current',
      current: '0.10.5',
    });
  });
});

describe('shouldShowUpdate (quick 261201-rnc)', () => {
  it.each([
    ['0.11.17', '0.11.16', false],
    ['0.12.0', '0.11.16', true],
    ['1.0.0', '0.11.16', true],
    ['0.11.17-beta.1', '0.11.16', false],
    ['0.12.0', '0.12.0-rc.1', false],
    ['0.12.0-rc.2', '0.12.0-rc.1', false],
    ['0.12.0-rc.1', '0.11.16', true],
  ])('minor: %s over %s is %s', (latest, current, shown) => {
    expect(shouldShowUpdate(latest, current, 'minor')).toBe(shown);
  });

  it('all shows every strictly newer version', () => {
    expect(shouldShowUpdate('0.11.17', '0.11.16', 'all')).toBe(true);
    expect(shouldShowUpdate('0.11.17-beta.1', '0.11.16', 'all')).toBe(true);
    expect(shouldShowUpdate('0.12.0', '0.11.16', 'all')).toBe(true);
  });

  it('off shows nothing, not even a new major', () => {
    expect(shouldShowUpdate('1.0.0', '0.11.16', 'off')).toBe(false);
  });

  it.each(['all', 'minor', 'off'] as const)(
    '%s is false for an equal, older or non-semver latest',
    (notify) => {
      expect(shouldShowUpdate('0.11.16', '0.11.16', notify)).toBe(false);
      expect(shouldShowUpdate('0.11.15', '0.11.16', notify)).toBe(false);
      expect(shouldShowUpdate('0.10.99', '0.11.16', notify)).toBe(false);
      expect(shouldShowUpdate('banana', '0.11.16', notify)).toBe(false);
      expect(shouldShowUpdate('1.0.0', 'banana', notify)).toBe(false);
    },
  );
});

describe('updateNotify tracer: config.json to the picker line (quick 261201-rnc)', () => {
  let tmp: string;
  let cacheFile: string;
  let configFile: string;
  let previousConfigFile: string | undefined;
  const LINE = 'qq update available · brew upgrade queque';

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qq-notify-'));
    cacheFile = path.join(tmp, 'queque', 'update-check.json');
    configFile = path.join(tmp, 'config.json');
    previousConfigFile = process.env.QQ_CONFIG_FILE;
    process.env.QQ_CONFIG_FILE = configFile;
    resetQqConfigCache();
    expect(
      writeUpdateCache(cacheFile, {
        version: 2,
        checkedAt: NOW,
        latest: '0.10.6',
        enginesNode: null,
        hint: LINE,
      }),
    ).toBe(true);
  });

  afterEach(() => {
    if (previousConfigFile === undefined) {
      delete process.env.QQ_CONFIG_FILE;
    } else {
      process.env.QQ_CONFIG_FILE = previousConfigFile;
    }
    resetQqConfigCache();
    vi.restoreAllMocks();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  function pickerLine(): string | null {
    return readUpdateHint({
      env: {},
      isTTY: true,
      cacheFile,
      currentVersion: '0.10.5',
      notify: loadQqConfig().updateNotify,
    });
  }

  it('hides a patch release with no config file (default minor)', () => {
    expect(pickerLine()).toBeNull();
  });

  it('shows a patch release with updateNotify all', () => {
    fs.writeFileSync(configFile, JSON.stringify({ updateNotify: 'all' }));
    expect(pickerLine()).toBe(LINE);
  });

  it('falls back to minor for an invalid value and keeps the other keys', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    fs.writeFileSync(configFile, JSON.stringify({ updateNotify: 'bogus', effort: 'high' }));
    expect(pickerLine()).toBeNull();
    expect(loadQqConfig().effort).toBe('high');
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('formatUpdateHint (Task 1 rows)', () => {
  it('returns null unless an update is available', () => {
    expect(formatUpdateHint({ state: 'unknown' })).toBeNull();
    expect(formatUpdateHint({ state: 'current', current: '0.10.5' })).toBeNull();
    expect(formatUpdateHint({ state: 'blocked', reason: 'CI' })).toBeNull();
  });

  it('points an unknown install at the releases page', () => {
    expect(formatUpdateHint(available(UNKNOWN))).toBe(`qq update available · ${RELEASES_URL}`);
    expect(RELEASES_URL).toBe('https://github.com/k-leumas/queque/releases');
  });

  it('uses the marker upgrade text', () => {
    expect(
      formatUpdateHint(
        available({
          method: 'marker',
          source: 'homebrew',
          upgradeCommand: 'brew upgrade queque',
          packaged: false,
        }),
      ),
    ).toBe('qq update available · brew upgrade queque');
    expect(
      formatUpdateHint(
        available({
          method: 'marker',
          source: 'aur',
          upgradeCommand: 'paru -S queque',
          packaged: true,
        }),
      ),
    ).toBe('qq update available · paru -S queque');
  });
});

describe('formatUpdateHint: one line per install method', () => {
  const NPM = 'npm i -g @k-leumas/queque-cli@latest';
  const UPSTREAM = 'qq update available';
  const rows: Array<[string, InstallInfo, string | null]> = [
    ['brew', BREW, 'qq update available · brew upgrade queque'],
    [
      'nvm',
      { method: 'nvm', upgradeCommand: NPM, note: 'this Node version only', packaged: false },
      `qq update available · ${NPM}`,
    ],
    [
      'system npm, non-writable',
      {
        method: 'npm',
        upgradeCommand: NPM,
        note: 'set a user npm prefix first, not sudo',
        packaged: false,
      },
      `qq update available · ${NPM}`,
    ],
    ['nix', { method: 'nix', upgradeCommand: null, packaged: false }, null],
    [
      'apt',
      { method: 'apt', upgradeCommand: 'sudo apt install --only-upgrade queque', packaged: true },
      `${UPSTREAM} · sudo apt install --only-upgrade queque`,
    ],
    [
      'aur',
      { method: 'aur', upgradeCommand: null, note: 'update via your AUR helper', packaged: true },
      `${UPSTREAM} · update via your AUR helper`,
    ],
    [
      'packaged, no command, no note',
      { method: 'rpm', upgradeCommand: null, packaged: true },
      `${UPSTREAM} · update it with your package manager`,
    ],
    ['windows-node', { method: 'windows-node', upgradeCommand: null, packaged: false }, null],
    ['unknown', UNKNOWN, `qq update available · ${RELEASES_URL}`],
  ];

  it.each(rows)('%s', (_label, install, expected) => {
    const line = formatUpdateHint(available(install));
    expect(line).toBe(expected);
    if (line !== null) {
      expect(line.length).toBeLessThanOrEqual(200);
      const controls = [...line].filter((ch) => ch.charCodeAt(0) < 0x20 || ch === '\u007f');
      expect(controls).toEqual([]);
    }
  });

  // The picker row is MODAL_MAX_COLUMNS wide minus the modal's 2 padding columns, and Ink cuts
  // the rest with an ellipsis: the command must end inside that, only a trailing note may go.
  it.each(rows.filter(([, install]) => install.upgradeCommand !== null))(
    '%s: the command fits an 80-column picker row',
    (_label, install) => {
      const line = formatUpdateHint(available(install)) ?? '';
      const commandEnd =
        line.indexOf(install.upgradeCommand ?? '') + (install.upgradeCommand ?? '').length;
      expect(commandEnd).toBeLessThan(MODAL_MAX_COLUMNS - 2);
    },
  );

  it('truncates an over-long line to 200 chars', () => {
    const line = formatUpdateHint(
      available({ method: 'marker', source: 'x', upgradeCommand: 'a'.repeat(300), packaged: true }),
    );
    expect(line?.length).toBe(200);
  });
});

describe('detectInstall (Task 1 rows)', () => {
  const CELLAR_APP =
    '/opt/homebrew/Cellar/queque/0.10.5/libexec/lib/node_modules/@k-leumas/queque-cli/dist/cli/app.js';
  const CELLAR_ROOT =
    '/opt/homebrew/Cellar/queque/0.10.5/libexec/lib/node_modules/@k-leumas/queque-cli';

  function deps(modulePath: string, files: Record<string, string> = {}): InstallDetectDeps {
    return {
      modulePath,
      execPath: '/opt/homebrew/bin/node',
      env: {},
      homeDir: '/Users/u',
      platform: 'darwin',
      realpath: (p) => p,
      readFile: (p) => files[p] ?? null,
      isWritable: () => true,
      runOwnerQuery: vi.fn(async () => ({ ok: false, stdout: '' })),
      readOsRelease: () => null,
    };
  }

  it('detects a Homebrew Cellar install', async () => {
    await expect(detectInstall(deps(CELLAR_APP))).resolves.toEqual({
      method: 'brew',
      upgradeCommand: 'brew upgrade queque',
      packaged: false,
    });
  });

  it('prefers a valid .install-source marker over the path rule', async () => {
    const marker = JSON.stringify({ source: 'aur', upgrade: 'paru -S queque' });
    await expect(
      detectInstall(deps(CELLAR_APP, { [`${CELLAR_ROOT}/.install-source`]: marker })),
    ).resolves.toEqual({
      method: 'marker',
      source: 'aur',
      upgradeCommand: 'paru -S queque',
      packaged: true,
    });
    const homebrew = JSON.stringify({ source: 'homebrew', upgrade: 'brew upgrade queque' });
    await expect(
      detectInstall(deps(CELLAR_APP, { [`${CELLAR_ROOT}/.install-source`]: homebrew })),
    ).resolves.toMatchObject({ method: 'marker', source: 'homebrew', packaged: false });
  });

  it.each([
    ['bad JSON', '{source:'],
    ['an unknown key', JSON.stringify({ source: 'aur', upgrade: 'paru -S queque', x: 1 })],
    ['a control char', JSON.stringify({ source: 'aur', upgrade: 'paru -S queque\u001b[2J' })],
    ['a long upgrade', JSON.stringify({ source: 'aur', upgrade: 'a'.repeat(121) })],
    ['a bad source', JSON.stringify({ source: 'Aur!', upgrade: 'paru -S queque' })],
  ])('ignores a marker with %s', async (_label, content) => {
    await expect(
      detectInstall(deps(CELLAR_APP, { [`${CELLAR_ROOT}/.install-source`]: content })),
    ).resolves.toMatchObject({ method: 'brew', upgradeCommand: 'brew upgrade queque' });
  });

  it('reports a source checkout as unknown', async () => {
    await expect(detectInstall(deps('/Users/x/dev/queque/dist/cli/app.js'))).resolves.toEqual({
      method: 'unknown',
      upgradeCommand: null,
      packaged: false,
    });
  });
});
