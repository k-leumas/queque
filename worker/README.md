# queque-updates Worker

qq's update check asks this Worker instead of the npm registry. It returns the same
`{ version, engines }` and counts one request per install per day by **version, OS and install
method** (brew, npm, pnpm, volta, ...: the same detection qq uses to pick the upgrade command).
A machine's very first check carries `; new` and is also counted in `installs`, so you get
new installs per channel with upgrades left out, plus daily active installs and version
adoption. No telemetry opt-in, no install id, no IP stored. qq falls back to the registry on any failure, and
`DO_NOT_TRACK=1` skips the Worker entirely (see docs/PRIVACY.md).

## Deploy (once)

```sh
cd worker
npx wrangler login
npx wrangler d1 create queque-updates          # paste the printed id into wrangler.jsonc
npx wrangler d1 execute queque-updates --remote --file=schema.sql
npx wrangler deploy                            # prints https://queque-updates.<you>.workers.dev
# optional: protect /v1/stats
npx wrangler secret put STATS_TOKEN
```

Then point qq at it, in `src/shared/update-check.ts`:

```ts
export const UPDATE_ENDPOINT_URL = 'https://queque-updates.<you>.workers.dev/v1/latest';
```

The URL is committed, not injected at build time, because the Homebrew formula builds qq from
the source tarball. Ship it in a release; installs start reporting on their next daily check.

## Read the numbers

```sh
curl -s https://queque-updates.<you>.workers.dev/v1/stats?days=30 \
  -H "Authorization: Bearer $STATS_TOKEN" | jq
```

or in SQL:

```sh
# installs and daily actives per channel (npm vs Homebrew vs ...), last 30 days
npx wrangler d1 execute queque-updates --remote --command \
  "SELECT method, SUM(installs) AS installs, ROUND(SUM(n) / 30.0) AS avg_daily_active
   FROM daily WHERE day >= date('now','-30 day') GROUP BY method ORDER BY installs DESC"
npx wrangler d1 execute queque-updates --remote --command \
  "SELECT day, SUM(n) AS active, SUM(installs) AS installs FROM daily GROUP BY day ORDER BY day DESC LIMIT 14"
npx wrangler d1 execute queque-updates --remote --command \
  "SELECT version, method, SUM(n) AS n FROM daily WHERE day >= date('now','-7 day')
   GROUP BY version, method ORDER BY n DESC"
```

## Badges

All three are [shields.io endpoint](https://shields.io/badges/endpoint-badge) badges, cached for an hour:

```html
<img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fqueque-updates.<you>.workers.dev%2Fv1%2Fbadge%2Finstalls" alt="installs">
<img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fqueque-updates.<you>.workers.dev%2Fv1%2Fbadge%2Factive" alt="daily active installs">
<img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fqueque-updates.<you>.workers.dev%2Fv1%2Fbadge%2Fversions" alt="share of installs on the latest version">
```

The README has the active-installs badge commented out until the Worker is live.

## What it counts, and what it doesn't

- One `??` in a terminal starts at most one check per 24 hours per install, from the daemon, so
  a day's total approximates that day's active installs. Weekly uniques can't be derived (there
  is no id); the badge shows the 7-day average of daily actives.
- CI, non-terminal runs, `QQ_NO_UPDATE_CHECK=1`, `"updateNotify": "off"` and `DO_NOT_TRACK=1`
  never reach the Worker, so the numbers are a floor.
- `installs` counts a machine once: its first check, when qq has no update cache yet
  (`~/.cache/queque/update-check.json`). Upgrades and reinstalls keep that file, so they don't
  count. Someone who deletes `~/.cache` or installs on a new machine counts again, and an install
  that never runs `??` in a terminal never counts.
- Only installs of the release that sets `UPDATE_ENDPOINT_URL`, or later, can be counted, and
  existing users already have a cache, so `installs` starts from zero at that release: it is new
  installs from then on, not a lifetime total.
- Versions before the release that sets `UPDATE_ENDPOINT_URL` still ask npm directly and are
  invisible here.
