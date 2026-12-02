---
phase: quick-261201-rnc
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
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
  - .wolf/memory.md
  - .wolf/cerebrum.md
autonomous: true
requirements: [quick-261201-rnc]

estimate:
  tokens: 90000
  raw_tokens: 90000
  tasks: 3
  confidence: low

must_haves:
  truths:
    - "With no `updateNotify` in config.json (default `minor`), `??` shows no update line when the cached latest is only a patch above the running qq (0.11.17 over 0.11.16). A new minor (0.12.0) or major (1.0.0) still shows `qq update available · <how>`"
    - "A newer prerelease of the running major.minor counts as patch level and is hidden under `minor` (0.11.17-beta.1 over 0.11.16, 0.12.0 over 0.12.0-rc.1, 0.12.0-rc.2 over 0.12.0-rc.1). A prerelease of a later minor (0.12.0-rc.1 over 0.11.16) is shown"
    - "`\"updateNotify\": \"all\"` shows the line for any newer version, as before this change. `\"off\"` shows nothing: `??` neither reads the update cache nor sends the `update-hint` request, so `??` never starts a registry check"
    - "The value is trimmed and case-insensitive. An invalid value (unknown string, boolean, number) falls back to `minor` with no warning, and the effort, privacy and safety keys in the same file still apply"
    - "The filter runs where the hint is read (readUpdateHint in the client, a fresh process per `??`), so a config.json change applies on the next `??` with no daemon restart. The daemon still prepares the line for any newer version. The cache schema (version 2), the IPC contract, src/cli/commands/daemon.ts and src/cli/commands/doctor.ts are unchanged"
    - "QQ_NO_UPDATE_CHECK, CI and the non-terminal gate still suppress the line and the request at every level"
    - "docs/CONFIGURATION.md, docs/config.example.json and docs/PRIVACY.md document `updateNotify`, and PRIVACY.md no longer claims a once-a-day display limit"
  artifacts:
    - path: src/shared/qq-config.ts
      provides: "UPDATE_NOTIFY_LEVELS, type UpdateNotify, DEFAULT_UPDATE_NOTIFY, the lenient `updateNotify` schema key, ResolvedQqConfig.updateNotify"
      contains: "updateNotify"
    - path: src/shared/update-check.ts
      provides: "shouldShowUpdate(latest, current, notify) and the required `notify` field on ReadUpdateHintDeps"
      exports: [shouldShowUpdate, readUpdateHint]
      contains: "shouldShowUpdate"
    - path: src/client/run-foreground.ts
      provides: "Reads loadQqConfig().updateNotify at `??` launch, passes it to readUpdateHint, and closes the update gate for `off`"
      contains: "updateNotify"
    - path: tests/update-check.test.ts
      provides: "Level matrix for shouldShowUpdate and readUpdateHint, the read-side design pin, and the config.json to picker-line tracer test"
      contains: "updateNotify"
    - path: tests/qq-config.test.ts
      provides: "updateNotify schema and loader tests that mirror the effort tests"
      contains: "UPDATE_NOTIFY_LEVELS"
    - path: tests/client-result.test.ts
      provides: "`??` wiring: the default level reaches readUpdateHint, `all` is passed through, `off` skips the cache read and the daemon request"
      contains: "updateNotify"
    - path: docs/CONFIGURATION.md
      provides: "`updateNotify` table row"
      contains: "`updateNotify`"
    - path: docs/config.example.json
      provides: "Example `updateNotify` value"
      contains: "\"updateNotify\": \"minor\""
  key_links:
    - from: src/client/run-foreground.ts
      to: src/shared/qq-config.ts
      via: "const updateNotify = loadQqConfig().updateNotify, read before the first frame"
      pattern: "loadQqConfig\\(\\)\\.updateNotify"
    - from: src/client/run-foreground.ts
      to: src/shared/update-check.ts
      via: "readUpdateHint({ env, isTTY, cacheFile, currentVersion, notify: updateNotify })"
      pattern: "notify: updateNotify"
    - from: src/shared/update-check.ts
      to: src/shared/qq-config.ts
      via: "import type { UpdateNotify } for ReadUpdateHintDeps.notify and shouldShowUpdate"
      pattern: "UpdateNotify"
---

<objective>
Show the picker's update line only for a new minor or major qq by default, so patch releases
(dependency bumps, docs and test fixes) stop nagging. Add a config.json field
`updateNotify`: `"all" | "minor" | "off"`, default `"minor"`. It is parsed like `effort`: trimmed,
case-insensitive, and an invalid value falls back to the default without affecting the rest of
the file. `all` keeps today's behaviour (any newer version). `off` suppresses the line the way
QQ_NO_UPDATE_CHECK does on the `??` path: no cache read and no `update-hint` request, so no
registry fetch starts from `??`. The QQ_NO_UPDATE_CHECK, CI and non-terminal gates do not change.

Placement decision: filter on the READ side (readUpdateHint in the client), not on the WRITE
side (createUpdateChecker.prepare in the daemon). Reasons:
1. The daemon reads config.json once. loadQqConfig caches it for the life of the process, which
   is why docs/CONFIGURATION.md says `effort` needs a daemon restart. A write-side filter would
   need the same restart. The `??` client is a new process for every `??`, so its
   loadQqConfig() reads the current file and a change applies on the next `??`.
2. The client already has config access. run-foreground.ts imports qq-config through
   telemetry-config (defaultConfigPath), and the privacy filter calls loadQqConfig() in the same
   process (gatherContext → filterContextEnvelope → isSensitivePath). The extra cost is at most
   one small synchronous file read before the first frame. There is no network call and no wait
   on the daemon, which matters because `??` latency is the main product constraint (cerebrum).
3. The cache already stores `latest`, and readUpdateHint already compares it with the running
   version to drop the line right after an upgrade. The level filter extends that one comparison.
4. Nothing changes on the daemon side or in the protocol: the cache schema stays `version: 2`,
   the IPC envelope and routing stay the same, and no new pong flag is needed (cerebrum
   Daemon/IPC rule). The daemon keeps preparing the line for any newer version, so switching
   from `minor` to `all` shows a pending patch line on the very next `??` with no fetch.

Out of scope (state this in the SUMMARY): `qq doctor`'s `update` row keeps reporting any newer
version. It is an explicit diagnostic, and it runs its own check when the user asks for it.
docs/PRIVACY.md says so, and points to QQ_NO_UPDATE_CHECK=1 to turn every check off.

Purpose: patch releases ship often (Renovate dependency bumps cut 0.11.15 and 0.11.16), and each
one put a nag on every `??` until the user upgraded.
Output: config field + read-side filter + `off` gate, tests, docs, three commits.
</objective>

<execution_context>
@~/.claude/gsd-core/workflows/execute-plan.md
@~/.claude/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@CLAUDE.md
@.wolf/cerebrum.md
@src/shared/qq-config.ts
@src/shared/update-check.ts

Read only these slices of the large files:
- src/client/run-foreground.ts lines 1-60 (imports) and 220-260 (the update-line block inside `resultMode === 'llm'`)
- tests/client-result.test.ts lines 1-165 (module mocks) and 1772-1930 (describe `runForegroundClient: update hint (quick 261117-jpp)`)
- tests/update-check.test.ts lines 1-50 (imports, BREW, NOW, HOUR) and 242-445 (describe `createUpdateChecker`)
- tests/qq-config.test.ts lines 36-121 (effort describes, the pattern to mirror)

<interfaces>
src/shared/qq-config.ts (pattern to copy for the new key):
- EFFORT_LEVELS = ['low','medium','high','xhigh','max'] as const; type Effort; DEFAULT_EFFORT
- effortSchema = z.preprocess(trim + toLowerCase for strings, z.enum(EFFORT_LEVELS)).optional().catch(undefined)
- qqConfigFileSchema = z.object({ effort, privacy, safety, telemetry }); a malformed key never fails the file
- ResolvedQqConfig { sensitivePathRegexes, redactLogKeys, allowFileRead, destructiveCommandRegexes, effort }
- loadQqConfig(): cached per process (cachedConfig); invalid JSON prints one console.warn and reads as {}; a readFileSync failure reads as {} silently
- resetQqConfigCache(): tests only
- No hand-built ResolvedQqConfig fixtures exist in tests/ or src/ (grepped), so the new required field breaks no fixture.

src/shared/update-check.ts:
- parseVersion(value): { core: [major, minor, patch], pre: string[] } | null (module-private, SEMVER_RE, 64-char cap)
- compareVersions(a, b): -1|0|1|null; isNewerVersion(latest, current): compareVersions === 1
- updateCheckBlockedBy(env, isTTY): 'QQ_NO_UPDATE_CHECK' | 'CI' | 'not a terminal' | null
- ReadUpdateHintDeps { env; isTTY; cacheFile; currentVersion }
- readUpdateHint(deps): gate → readUpdateCache → null unless cache.hint and cache.latest → isNewerVersion(cache.latest, currentVersion) ? cache.hint : null; never throws
- createUpdateChecker / formatUpdateHint / computeStatus: daemon + doctor side, NOT changed by this plan

src/client/run-foreground.ts (llm branch, about line 227): updateGateOpen = updateCheckBlockedBy(process.env, process.stdout.isTTY === true) === null; updateHint = updateGateOpen ? readUpdateHint({ env: process.env, isTTY: true, cacheFile: path.join(updateCacheDir({...}), UPDATE_CACHE_FILE_NAME), currentVersion: __QUEQUE_VERSION__ }) : null; updatePrepare = updateGateOpen ? Promise.race([requestDaemonOnce(socketPath, { kind: 'update-hint' }, UPDATE_HINT_REQUEST_TIMEOUT_MS), unref'd timer]) : Promise.resolve()

Test harness facts:
- vitest.config.ts sets env QQ_NO_UPDATE_CHECK=1 for every test; update-check unit tests pass `env` explicitly.
- tests/update-check.test.ts `createUpdateChecker` describe: tmp dir per test, cacheFile = tmp/queque/update-check.json, seed(partial UpdateCache) via writeUpdateCache (checkedAt now = fresh, so prepare() does not fetch), LINE = 'qq update available · brew upgrade queque', take(env = {}, isTTY = true, currentVersion = '0.10.5') wraps readUpdateHint, makeChecker() with currentVersion '0.10.5' and a fetch mock that returns 0.11.0.
- tests/client-result.test.ts mocks node:fs with only writeFileSync and realpathSync, so the code under test's loadQqConfig() hits a missing readFileSync, swallows it and resolves the defaults. update-check.js is partially mocked (readUpdateHintMock), and cli/commands/telemetry.js too (requestDaemonOnceMock). Helpers in the update-hint describe: openGate() (stubs QQ_NO_UPDATE_CHECK and CI to '' plus TTY on), seedPreparedLine(hint), firstFrame(), HINT constant, socket '/tmp/qq-test-999.sock'.
</interfaces>
</context>

<tasks>

<task type="tracer" tdd="true">
  <name>Task 1: Tracer — config.json updateNotify reaches the picker line (default minor hides patch releases)</name>
  <files>src/shared/qq-config.ts, src/shared/update-check.ts, src/client/run-foreground.ts, tests/update-check.test.ts, tests/qq-config.test.ts, tests/client-result.test.ts</files>
  <precondition>node_modules is installed in this worktree (`test -d node_modules/.bin`); if it is missing, run `pnpm install --frozen-lockfile --offline` first.</precondition>
  <behavior>
    - shouldShowUpdate('0.11.17', '0.11.16', 'minor') is false; ('0.12.0', '0.11.16', 'minor') and ('1.0.0', '0.11.16', 'minor') are true
    - Same-minor prereleases are patch level under minor: ('0.11.17-beta.1', '0.11.16'), ('0.12.0', '0.12.0-rc.1') and ('0.12.0-rc.2', '0.12.0-rc.1') are all false; a later-minor prerelease ('0.12.0-rc.1', '0.11.16') is true
    - 'all' is true for every strictly newer version ('0.11.17' and '0.11.17-beta.1' over '0.11.16'); 'off' is false even for '1.0.0' over '0.11.16'
    - Every level is false for equal, older or non-semver input ('0.11.16' over '0.11.16', '0.11.15' over '0.11.16', 'banana' over '0.11.16')
    - readUpdateHint with a seeded cache (latest '0.10.6', hint LINE, current '0.10.5'): null under 'minor', LINE under 'all', null under 'off'; latest '0.11.0' and '1.0.0' give LINE under 'minor'; latest '0.10.6-beta.1' is null under 'minor' and LINE under 'all'
    - Read-side design pin: after seed({ latest: '0.10.6' }) and makeChecker().checker.prepare(), the cache hint is LINE (the daemon still prepares it), take() under 'minor' is null, and under 'all' it is LINE with no fetch
    - Tracer end to end (real config file, QQ_CONFIG_FILE, resetQqConfigCache): with the cache seeded at latest '0.10.6' + LINE, readUpdateHint({ ..., notify: loadQqConfig().updateNotify }) is null with no config file, LINE with { updateNotify: 'all' }, and null with { updateNotify: 'bogus', effort: 'high' } while loadQqConfig().effort stays 'high' and console.warn is never called
    - qqConfigFileSchema: UPDATE_NOTIFY_LEVELS equals ['all', 'minor', 'off'] and DEFAULT_UPDATE_NOTIFY is 'minor'; ' ALL ' → 'all' and 'Off' → 'off'; 'bogus', false and 3 → undefined while privacy keys survive; no `updateNotify` key appears when the file has none; loadQqConfig reads 'all' from the file and defaults to 'minor'
    - client-result: the existing "reads the prepared line with the gate, this version and the shared cache file" assertion also expects notify: 'minor' (the default level reaches readUpdateHint from a real `??` run)
  </behavior>
  <action>
Write the tests in the behavior list first and run them to watch them fail (RED). Then implement:

1. src/shared/qq-config.ts. Next to EFFORT_LEVELS, add an exported `UPDATE_NOTIFY_LEVELS = ['all', 'minor', 'off'] as const`, an exported `type UpdateNotify` derived from it, and an exported `DEFAULT_UPDATE_NOTIFY: UpdateNotify = 'minor'`. Add `updateNotifySchema` with exactly the shape of effortSchema (preprocess trim + lowercase for strings, z.enum of the levels, .optional().catch(undefined)). Its doc comment says which releases show the `??` update line, that an invalid value becomes undefined and then the default instead of failing the whole file, and that this follows the effort rule (an allow list with a lenient fallback, as cerebrum asks). Add `updateNotify: updateNotifySchema` to qqConfigFileSchema right after `effort`, add `updateNotify: UpdateNotify` to ResolvedQqConfig, and set it in loadQqConfig to the file value or DEFAULT_UPDATE_NOTIFY. Do not add a resolver like resolveEffort, and do not touch defaultConfigPath or readConfigFile.

2. src/shared/update-check.ts. Add `import type { UpdateNotify } from './qq-config.js'` (type-only, which avoids a runtime cycle). Add an exported `shouldShowUpdate(latest: string, current: string, notify: UpdateNotify): boolean`:
   - 'off' returns false.
   - Not isNewerVersion(latest, current) returns false.
   - 'all' returns true.
   - 'minor' parses both with parseVersion and returns true only when the latest major is higher, or the majors are equal and the latest minor is higher. Prerelease identifiers play no part at this step. As a result, a newer prerelease of the same major.minor counts as patch level, and a prerelease of a later minor shows.
   Its doc comment lists those rules with one example each. Add a required `notify: UpdateNotify` field to ReadUpdateHintDeps, documented as config.json `updateNotify`, which the client reads fresh for each `??`. In readUpdateHint, return null right after the env + TTY gate when notify is 'off', before any cache read. Replace the final isNewerVersion check with shouldShowUpdate(cache.latest, deps.currentVersion, deps.notify). Update the module header comment and the readUpdateHint doc comment with the placement decision: the daemon still prepares the line for any newer version, and the client filters by updateNotify, so a config change applies on the next `??` without a daemon restart. Do not change createUpdateChecker, formatUpdateHint, computeStatus, updateCacheSchema or the IPC contract.

3. src/client/run-foreground.ts. Import loadQqConfig from '../shared/qq-config.js'. In the update-line block of the llm branch, declare `const updateNotify = loadQqConfig().updateNotify;` just before updateGateOpen, and pass `notify: updateNotify` to readUpdateHint. Leave updateGateOpen as it is in this task (Task 2 adds the `off` gate). Extend the block comment by one line: the update level comes from config.json, which is read in this fresh process.

4. Tests:
   - tests/update-check.test.ts: import shouldShowUpdate, and DEFAULT_UPDATE_NOTIFY, loadQqConfig, resetQqConfigCache and type UpdateNotify from '../src/shared/qq-config.js'. Add a describe for the shouldShowUpdate matrix. In the createUpdateChecker describe, give take() a fourth parameter `notify: UpdateNotify = DEFAULT_UPDATE_NOTIFY` that is passed to readUpdateHint, then add the readUpdateHint level cases and the read-side design pin. The existing cases use 0.11.0 over 0.10.5, a minor bump, so they stay green with no edits. Add a new describe for the tracer end-to-end case. It gets its own tmp dir for the config file and the cache. In beforeEach it saves QQ_CONFIG_FILE, points it at the tmp config.json and calls resetQqConfigCache. In afterEach it restores the variable (delete it when it was unset), calls resetQqConfigCache and vi.restoreAllMocks, and removes the tmp dir. This copies the `loadQqConfig effort` describe in tests/qq-config.test.ts.
   - tests/qq-config.test.ts: add two describes after the effort describes: `updateNotify config key` for the schema and `loadQqConfig updateNotify` for the loader, with the same setup as `loadQqConfig effort`. Mirror the effort cases one for one, including the invalid-value case: privacy patterns kept and console.warn not called.
   - tests/client-result.test.ts: add `notify: 'minor'` to the expect.objectContaining in "reads the prepared line with the gate, this version and the shared cache file". Make no other edits in this task.

Then run the verify command (GREEN). Before staging, run biome on the changed files (user memory: lint before commit). Restore the curated .wolf/anatomy.md lines and drop the `auto-detected` buglog.json noise the OpenWolf hook adds (cerebrum Do-Not-Repeat 2026-11-15). Then update the .wolf/anatomy.md descriptions of src/shared/qq-config.ts and src/shared/update-check.ts, and append one .wolf/memory.md line. Run each git command on its own; compound git commands are blocked in worktrees. Commit the code with the .wolf changes using `git commit -F` and a message file in the scratchpad named 261201-rnc-task1-msg.txt. Header: `feat(update-check): show the update line only for new minor or major releases`. The body says patch releases no longer show the `??` update line by default, names the new `updateNotify` config field (all | minor | off, default minor), and says the filter runs in the client at read time so config changes need no daemon restart. Header and body lines must be at most 100 characters. Do not add a Co-Authored-By trailer: the user's memory overrides the default attribution.
  </action>
  <verify>
    <automated>pnpm exec vitest run tests/update-check.test.ts tests/qq-config.test.ts tests/client-result.test.ts && pnpm typecheck && pnpm exec biome check src/shared/qq-config.ts src/shared/update-check.ts src/client/run-foreground.ts tests/update-check.test.ts tests/qq-config.test.ts tests/client-result.test.ts && test "$(grep -c 'shouldShowUpdate' src/shared/update-check.ts)" -ge 2 && grep -q 'notify: updateNotify' src/client/run-foreground.ts && grep -q 'loadQqConfig().updateNotify' src/client/run-foreground.ts</automated>
  </verify>
  <done>Every behavior bullet has a passing test. Under the default level, a patch-only release produces no update line in the picker, while minor and major releases still do. The config value flows config.json → loadQqConfig → run-foreground → readUpdateHint. `git diff --quiet f2c1e9d -- src/cli/commands/daemon.ts src/cli/commands/doctor.ts src/contracts/ipc.ts`, run as a single command, exits 0. One `feat(update-check)` commit, no Co-Authored-By trailer, commitlint-clean.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: `off` turns the whole `??` update path off (no cache read, no daemon request)</name>
  <files>src/client/run-foreground.ts, tests/client-result.test.ts</files>
  <behavior>
    - Gate open (openGate) with config updateNotify 'off' and a prepared line seeded: readUpdateHintMock is not called, requestDaemonOnceMock is not called, and the first frame's updateHint is undefined
    - Gate open with updateNotify 'all': readUpdateHintMock is called with objectContaining({ notify: 'all' }), and requestDaemonOnceMock is called with ('/tmp/qq-test-999.sock', { kind: 'update-hint' }, 500)
    - Gate open with no override (defaults): the existing wake-up and first-frame tests stay green unchanged
    - QQ_NO_UPDATE_CHECK=1 or a non-terminal stdout with updateNotify 'all' still sends nothing (the env + TTY gate still wins)
  </behavior>
  <action>
Write the client-result tests first (RED), then implement:

1. tests/client-result.test.ts. Next to the other hoisted mocks, add a vi.hoisted holder `qqConfigOverride` with an optional `updateNotify` field. Add a partial `vi.mock('../src/shared/qq-config.js', async (importOriginal) => ...)` that spreads the actual module and replaces `loadQqConfig` with a wrapper. The wrapper calls the actual loadQqConfig and, only when the holder's `updateNotify` is set, returns a copy with that level. Every other caller, the privacy filter included, keeps real behaviour. Add a comment like the existing ones: node:fs is mocked here, so the config level is injected instead of read from a file, and qq-config.test.ts covers the parsing. In the update-hint describe's beforeEach, reset the holder to an unset level. Add the behavior cases using openGate, seedPreparedLine and firstFrame. For the env-gate case, stub QQ_NO_UPDATE_CHECK to '1' after openGate with vi.stubEnv.

2. src/client/run-foreground.ts. Make updateGateOpen also require `updateNotify !== 'off'`, combined with the existing updateCheckBlockedBy check, so `off` skips both the synchronous cache read and the fire-and-forget `update-hint` request. With no request, the daemon never fetches from `??`. Update the block comment: `off` closes the same gate QQ_NO_UPDATE_CHECK closes on the `??` path, and `qq doctor` is unaffected. readUpdateHint keeps its own 'off' short-circuit from Task 1 as a second guard.

Run the verify command (GREEN). Run biome on the changed files before staging, and handle the .wolf noise and a memory.md line as in Task 1. Commit with `git commit -F`, message file 261201-rnc-task2-msg.txt. Header: `feat(update-check): skip the update request when updateNotify is off`. The body says `off` now also stops `??` from asking the daemon to check the registry. Lines at most 100 characters, no Co-Authored-By trailer.
  </action>
  <verify>
    <automated>pnpm exec vitest run tests/client-result.test.ts tests/update-check.test.ts tests/qq-config.test.ts && pnpm typecheck && pnpm exec biome check src/client/run-foreground.ts tests/client-result.test.ts && grep -q "updateNotify !== 'off'" src/client/run-foreground.ts && grep -q 'qqConfigOverride' tests/client-result.test.ts</automated>
  </verify>
  <done>With `"updateNotify": "off"`, a `??` in a terminal shows no update line, reads no cache and sends no `update-hint` request. `all` and the default still wake the daemon. The env + TTY gate still overrides every level. One `feat(update-check)` commit, no Co-Authored-By trailer.</done>
</task>

<task type="auto">
  <name>Task 3: Document updateNotify and run the full verification</name>
  <files>docs/CONFIGURATION.md, docs/config.example.json, docs/PRIVACY.md, .wolf/cerebrum.md, .wolf/anatomy.md, .wolf/memory.md</files>
  <action>
1. docs/config.example.json: add `"updateNotify": "minor"` right after the `effort` line.

2. docs/CONFIGURATION.md: add a table row right after `effort`. Field `updateNotify`; type `"all" \| "minor" \| "off"`, with the pipes escaped as in the effort row. The Purpose cell says:
   - Which new qq releases show the `qq update available` line in `??`.
   - `minor` (default) shows it for a new minor or major release (0.12.0, 1.0.0) and skips patch releases (0.11.17), which are mostly dependency and doc fixes. A newer prerelease of the minor you run counts as a patch.
   - `all` shows it for any newer version.
   - `off` hides it, and `??` stops starting the daily registry check. `qq doctor` still checks and lists any newer version, and `QQ_NO_UPDATE_CHECK=1` turns every check off (link `PRIVACY.md#update-check`).
   - Trimmed and case-insensitive. Invalid values fall back to `minor` without affecting the rest of the file.
   - Takes effect on the next `??`, with no daemon restart, unlike `effort`.
   Then run `pnpm exec biome format --write docs/CONFIGURATION.md`. Biome 2.6 formats Markdown, so it realigns the padded table columns; do not hand-pad them.

3. docs/PRIVACY.md, `## Update check` section:
   - Rewrite the **How often you see it.** paragraph. Its current sentence describes a daily display limit, which has been wrong since quick 261117-jpp: the line shows on every `??` until you upgrade. The new text says that, says that by default only a new minor or major release shows it while patch releases do not, and that `updateNotify` in config.json changes which releases count (link CONFIGURATION.md).
   - In **Turning it off.**, add: `"updateNotify": "off"` in config.json hides the line and stops `??` from starting the check, `qq doctor` still checks when you run it, and `QQ_NO_UPDATE_CHECK=1` turns off both.
   - Keep the other paragraphs as they are. Then run `pnpm exec biome format --write docs/PRIVACY.md`.

4. .wolf/cerebrum.md: append one sentence to the existing Key Learnings bullet **Update notifier**. It says `updateNotify` (all | minor | off, default minor) is applied on the client read side through shouldShowUpdate in readUpdateHint, the daemon still prepares the line for any newer version, `off` also closes the client's `update-hint` gate, and `qq doctor` still reports any newer version. Update the .wolf/anatomy.md descriptions of the three docs files if they have entries, and append a .wolf/memory.md line. Restore the curated anatomy lines and drop the auto-detected buglog.json noise before staging (cerebrum Do-Not-Repeat 2026-11-15).

5. Full verification, in order:
   - Biome on every file changed in this plan.
   - `pnpm typecheck`.
   - The full suite: `QQ_TEST_BASH=/opt/local/bin/bash VITEST_MAX_WORKERS=4 pnpm exec vitest run`.
   - The same suite on a pty, like the pre-push hook (user memory): `script -q /dev/null env QQ_TEST_BASH=/opt/local/bin/bash VITEST_MAX_WORKERS=4 pnpm exec vitest run`.
   If only the known load-flaky timing tests fail (command-words-fuzz, bash-widget b22; check `uptime`), rerun those files alone. Do not loosen their guards (cerebrum). Any other failure is real: fix it and log it in .wolf/buglog.json.

6. Commit the docs with the .wolf changes using `git commit -F`, message file 261201-rnc-task3-msg.txt. Header: `docs(config): document the updateNotify setting`. The body mentions the corrected PRIVACY.md display-frequency text. Lines at most 100 characters, no Co-Authored-By trailer. Run each git command on its own.
  </action>
  <verify>
    <automated>pnpm exec biome check docs/CONFIGURATION.md docs/config.example.json docs/PRIVACY.md src/shared/qq-config.ts src/shared/update-check.ts src/client/run-foreground.ts tests/update-check.test.ts tests/qq-config.test.ts tests/client-result.test.ts && grep -q '"updateNotify": "minor"' docs/config.example.json && grep -q '`updateNotify`' docs/CONFIGURATION.md && grep -q 'updateNotify' docs/PRIVACY.md && ! grep -q 'at most once a day across all terminals' docs/PRIVACY.md && node -e "JSON.parse(require('node:fs').readFileSync('docs/config.example.json','utf8'))" && pnpm exec vitest run tests/docs-links.test.ts && pnpm typecheck && QQ_TEST_BASH=/opt/local/bin/bash VITEST_MAX_WORKERS=4 pnpm exec vitest run</automated>
  </verify>
  <done>The three docs describe `updateNotify` accurately, and the example config parses. The full suite passes both off and on a pty, apart from the known load-flaky timing files, which pass when rerun alone. The cerebrum records the read-side placement. One `docs(config)` commit, no Co-Authored-By trailer. The working tree is clean after the commit.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| config.json → `??` client | A user-owned file. Its value picks which releases show the line and whether `??` wakes the update check |
| update cache → `??` client | update-check.json in a private 0700 dir that the daemon writes. `latest` and `hint` are already schema-validated on read |
| `??` client → daemon → registry | The `update-hint` request is the only `??` trigger for the npm registry fetch |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-rnc-01 | Tampering | qq-config.ts `updateNotify` parse | low | mitigate | Allow list: z.enum of the three levels after trim and lowercase; anything else, through .catch(undefined), becomes `minor`. A bad value never fails the file, so it cannot drop the privacy or safety patterns (cerebrum: fail closed with an allow list). Covered by the invalid-value tests in Task 1 |
| T-rnc-02 | Information disclosure | registry request when the user chose `off` | low | mitigate | Task 2 closes the client's update gate for `off`, so `??` sends no `update-hint` and the daemon never fetches from `??`. `qq doctor` still checks when run explicitly; docs/PRIVACY.md says so and names QQ_NO_UPDATE_CHECK=1 for no check at all |
| T-rnc-03 | Denial of service | `??` first-frame latency | low | accept | At most one small synchronous config.json read, cached for the process, in a client that loads the same file through the privacy filter anyway. No network and no daemon wait are added before the first frame |
| T-rnc-04 | Spoofing | cached `latest` compared by shouldShowUpdate | low | mitigate | Unchanged validation: readUpdateCache checks the private dir and the zod schema (SEMVER_RE, 64-char cap, control-character refine on hint). shouldShowUpdate returns false for non-semver input at every level (tested) |
| T-rnc-SC | Tampering | npm/pip/cargo installs | high | mitigate | No dependency changes: package.json and pnpm-lock.yaml are untouched, and there is no install task. The only install is the existing `pnpm install --frozen-lockfile --offline` precondition from the lockfile |
</threat_model>

<verification>
- `pnpm exec vitest run tests/update-check.test.ts tests/qq-config.test.ts tests/client-result.test.ts tests/docs-links.test.ts` passes
- `pnpm typecheck` passes
- `pnpm exec biome check` on every changed source, test and doc file passes
- `QQ_TEST_BASH=/opt/local/bin/bash VITEST_MAX_WORKERS=4 pnpm exec vitest run` passes, and passes again under `script -q /dev/null env ...` (pty)
- `git diff --quiet f2c1e9d -- src/cli/commands/daemon.ts src/cli/commands/doctor.ts src/contracts/ipc.ts` exits 0 (daemon, doctor and IPC are untouched)
- `git log --format=%B -3` shows no Co-Authored-By line, and all three headers are 100 characters or fewer
</verification>

<success_criteria>
- Default `minor`: patch-only and same-minor-prerelease updates show no `??` line; minor and major updates do
- `all` restores the old any-newer behaviour; `off` shows nothing and starts no registry check from `??`
- An invalid or missing `updateNotify` behaves as `minor`, and the rest of config.json still applies
- A config change applies on the next `??` with no daemon restart (the filter is on the read side)
- QQ_NO_UPDATE_CHECK, CI and the non-terminal gates are unchanged at every level
- Docs updated. Three commits: two `feat(update-check)` and one `docs(config)`, commitlint-clean, no Co-Authored-By trailer
</success_criteria>

<output>
Create `.planning/quick/261201-rnc-update-notifier-show-hint-only-for-minor/261201-rnc-SUMMARY.md` when done. State the read-side placement decision and that `qq doctor` keeps reporting any newer version (out of scope).
</output>
