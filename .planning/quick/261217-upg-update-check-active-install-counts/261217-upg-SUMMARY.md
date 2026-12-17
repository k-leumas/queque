---
phase: quick-261217-upg
plan: 01
subsystem: update-check
status: in-review
tags: [update-notifier, usage, worker, privacy, readme]
requires: [quick-261117-jpp update notifier, quick-261201-rnc updateNotify]
provides:
  - UPDATE_ENDPOINT_URL (own endpoint, '' = registry only)
  - updateUserAgent(version, platform, method)
  - endpoint-first fetchLatestRelease with registry fallback
  - worker/ (Cloudflare Worker + D1) counting daily checks by version, OS, install method
  - README installs + star badges, PRIVACY.md update-check section
---

# Quick 261217-upg: active installs from the update check

Opt-in telemetry has no opt-ins and no baked key, so there was no way to see active installs or
versions. The daemon's once-a-day update check already runs only for real terminal users; it now
asks QueQue's own Worker first with `User-Agent: qq/<version> (<platform>; <method>)`. The Worker
answers with npm's latest and counts the request. Any failure falls back to the registry;
DO_NOT_TRACK skips the Worker.

Pending (human): deploy worker/, set UPDATE_ENDPOINT_URL, uncomment the README active badge.

Verification: tests/update-check.test.ts adds 8 tests (96 total, all pass); `pnpm lint` and
`pnpm typecheck` clean. The full suite's 54 failures are identical on main (no zsh in the runner).
