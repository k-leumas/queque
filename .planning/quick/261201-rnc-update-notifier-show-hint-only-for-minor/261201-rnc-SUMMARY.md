---
phase: quick-261201-rnc
plan: 01
subsystem: update-check
status: complete
tags: [update-notifier, config, client, docs]
requires: [quick-261117-jpp update notifier]
provides:
  - config.json `updateNotify` (all | minor | off, default minor)
  - shouldShowUpdate(latest, current, notify)
  - read-side level filter in readUpdateHint
  - `off` closes the `??` update gate (no cache read, no update-hint request)
affects: [src/shared/qq-config.ts, src/shared/update-check.ts, src/client/run-foreground.ts, docs]
tech-stack:
  added: []
  patterns:
    - lenient zod allow-list config key (same shape as effort)
    - partial vi.mock of qq-config with a hoisted override holder
key-files:
  created: []
  modified:
    - src/shared/qq-config.ts
    - src/shared/update-check.ts
    - src/client/run-foreground.ts
    - tests/update-check.test.ts
    - tests/qq-config.test.ts
    - tests/client-result.test.ts
    - docs/CONFIGURATION.md
    - docs/config.example.json
    - docs/PRIVACY.md
    - .wolf/anatomy.md
    - .wolf/cerebrum.md
    - .wolf/memory.md
decisions:
  - updateNotify is filtered on the read side (client readUpdateHint), not in the daemon, so a config change applies on the next ?? without a daemon restart
  - Under minor, prerelease identifiers are ignored; only a higher major, or a higher minor within the same major, shows
  - qq doctor keeps reporting any newer version (out of scope, documented in PRIVACY.md)
metrics:
  duration: ~12 min
  completed: 2026-12-01
actuals:
  tokens: 12000
  tasks: 3
  commits: 3
plan_head_before: 90359bc4c5dabf38bc5bdfcaf1d5081f61601078
plan_head_after: cabf09a8ab5de8bfdf1a20fcd88fc01a57075cb3
---

# Phase quick-261201-rnc Plan 01: Update notifier shows only minor/major releases Summary

The `??` update line is now filtered by a new config.json field, `updateNotify` (all | minor | off,
default `minor`). The filter is `shouldShowUpdate`, which runs when the `??` client calls
`readUpdateHint`. Patch releases and newer prereleases of the running minor no longer show the line.
`off` also stops `??` from reading the cache and from sending the `update-hint` request.

## What was built

- **src/shared/qq-config.ts**: `UPDATE_NOTIFY_LEVELS`, `type UpdateNotify`,
  `DEFAULT_UPDATE_NOTIFY = 'minor'`, a lenient `updateNotifySchema` (trimmed, case-insensitive,
  `.catch(undefined)`, same shape as `effortSchema`), and `ResolvedQqConfig.updateNotify`.
- **src/shared/update-check.ts**: `shouldShowUpdate(latest, current, notify)` and a required
  `notify` field on `ReadUpdateHintDeps`. `readUpdateHint` returns null for `off` before the cache
  read. It now uses `shouldShowUpdate` where it used `isNewerVersion`. The module and doc comments
  record why the filter runs on the read side. The import of `UpdateNotify` is type-only, so it
  adds no runtime cycle.
- **src/client/run-foreground.ts**: `const updateNotify = loadQqConfig().updateNotify` is read
  before the first frame and passed as `notify: updateNotify`. `updateGateOpen` also requires
  `updateNotify !== 'off'`.
- **Docs**: a `updateNotify` row in CONFIGURATION.md (realigned with biome),
  `"updateNotify": "minor"` in config.example.json, and two PRIVACY.md fixes. The display-frequency
  text was wrong since 261117-jpp: it claimed a once-a-day limit, but the line shows on every `??`
  until you upgrade. The "Turning it off" paragraph now covers `off` versus `QQ_NO_UPDATE_CHECK=1`.

## Placement decision (read side)

The daemon still prepares the line for any newer version. The client filters it by `updateNotify`
at read time. The `??` client is a new process for each `??` and calls `loadQqConfig()` fresh, so a
config change applies on the next `??` with no daemon restart. The daemon's `effort` setting, by
contrast, does need a restart. Switching from `minor` to `all` shows a pending patch line right away,
with no fetch. The cache schema (version 2), the IPC contract, src/cli/commands/daemon.ts and
src/cli/commands/doctor.ts are unchanged: `git diff --quiet f2c1e9d -- daemon.ts doctor.ts ipc.ts`
exits 0.

**Out of scope:** `qq doctor`'s `update` row still reports any newer version. It is an explicit
diagnostic and runs its own check, as PRIVACY.md says. `QQ_NO_UPDATE_CHECK=1` turns every check off.

## Commits

| Task | Commit  | Message |
| ---- | ------- | ------- |
| 1 (tracer) | c6c879b | feat(update-check): show the update line only for new minor or major releases |
| 2    | f25ccd5 | feat(update-check): skip the update request when updateNotify is off |
| 3    | cabf09a | docs(config): document the updateNotify setting |

No Co-Authored-By trailers. All header and body lines are 100 characters or fewer. commitlint and
lefthook (typecheck, lint) passed on each commit.

## Verification

- Task 1 RED: 25 failing tests before implementation. GREEN: 181/181 in update-check, qq-config and
  client-result. Tracer gate: the automated verify was re-run end to end and passed before expanding.
- Task 2 RED: the `off` client test failed. GREEN: 184/184 in the three files.
- `pnpm typecheck`: clean. `biome check` on all 9 changed source, test and doc files: clean.
- `tests/docs-links.test.ts`: 4/4. `docs/config.example.json` parses.
- Full suite: `QQ_TEST_BASH=/opt/local/bin/bash VITEST_MAX_WORKERS=4 pnpm exec vitest run` passed
  72 files and 2048 tests (61 s).
- Same suite on a pty (`script -q /dev/null env ...`): 72 files and 2048 tests passed (46 s). No
  flaky reruns were needed (load average about 3).

## Deviations from Plan

**1. [Test design] The `off` read-side unit test seeds a valid cache instead of a corrupt one.**
A valid cache with latest `1.0.0` and a `JSON.parse` spy proves that `off` returns before the cache
read. `minor` on the same cache returns the line, which shows the seed works. A corrupt cache would
return null at every level and prove nothing. This is an extra test beyond the behavior list.

**2. [Test coverage] The client test for "the env + TTY gate still wins" checks both
QQ_NO_UPDATE_CHECK=1 and a non-terminal stdout under `all`, in one test.**

No .wolf/buglog.json entries: no bugs were fixed and no unexpected test failures occurred. The
RED failures were intentional. The OpenWolf hook added no anatomy or buglog noise in this worktree.
`update-check.ts` had no .wolf/anatomy.md entry, so one was added. The three docs files have no
anatomy entries, so none were changed.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: src/shared/qq-config.ts, src/shared/update-check.ts, src/client/run-foreground.ts,
  tests/update-check.test.ts, tests/qq-config.test.ts, tests/client-result.test.ts,
  docs/CONFIGURATION.md, docs/config.example.json, docs/PRIVACY.md
- FOUND commits: c6c879b, f25ccd5, cabf09a. All are ancestors of HEAD, and
  `git rev-list --count 90359bc..HEAD` = 3.
