---
gsd_state_version: "1.0"
milestone: v1.0
current_phase: 7
current_phase_name: Context-Aware Learning and Ambient Suggestions
status: planning
stopped_at: Phase 11 complete, ready to plan Phase 7
last_updated: "2026-12-02T02:12:40.533Z"
last_activity: 2026-11-15
last_activity_desc: Phase 11 complete, transitioned to Phase 7
state_head: cabf09a8ab5de8bfdf1a20fcd88fc01a57075cb3
progress:
  total_phases: 15
  completed_phases: 8
  total_plans: 67
  completed_plans: 67
  percent: 73
milestone_name: milestone
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-10-30)

**Core value:** Turn natural-language intent into a shell command that feels native to the terminal workflow, not bolted on top of it.
**Current focus:** Phase 11 — Multi-shell trigger support (bash, fish-ready)

## Current Position

Phase: 7 — Context-Aware Learning and Ambient Suggestions
Plan: Not started
Next: /gsd-execute-phase 09.1 --gaps-only — run 09.1-10 (CR-01: keys sharing one stdin read), then /gsd-verify-work 09.1 to re-test UAT test 5
Status: Ready to plan
Last activity: 2026-11-15 — Phase 11 complete, transitioned to Phase 7

Progress: [███████░░░] 73%

## Performance Metrics

**Velocity:**

- Total plans completed: 43
- Average duration: -
- Total execution time: 0.0 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 03 | 3 | - | - |
| 9 | 6 | - | - |
| 09.1 | 10 | - | - |
| 10 | 13 | - | - |
| 11 | 11 | - | - |

**Recent Trend:**

- Last 5 plans: -
- Trend: Stable

| Phase 02-intent-router-and-context-pipeline P01 | 7 | 2 tasks | 3 files |
| Phase 02-intent-router-and-context-pipeline P02 | 26 | 3 tasks | 13 files |
| Phase 02-intent-router-and-context-pipeline P03 | 11 | 2 tasks | 8 files |
| Phase 06-hardening-privacy-defaults-and-extension-seams P02 | 20min | 3 tasks | 7 files |
| Phase 08 P01 | 2min | 1 tasks | 2 files |
| Phase 08 P02 | 12min | 3 tasks | 13 files |
**Per-Plan Metrics:**

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| Phase 09 P01 | 11min | 3 tasks | 13 files |
| Phase 09 P02 | 6min | 2 tasks | 4 files |
| Phase 09 P03 | 5min | 3 tasks | 11 files |
| Phase 09 P04 | 7min | 2 tasks | 9 files |
| Phase 09 P06 | 17 min | 2 tasks | 11 files |
| Phase 09.1 P08 | 11min | 2 tasks | 4 files |
| Phase 09.1 P09 | 8 min | 3 tasks | 12 files |
| Phase 09.1 P10 | 22min | 3 tasks | 8 files |

## Accumulated Context

### Roadmap Evolution

- Phase 3.1 inserted after Phase 3: update interface and interactivity to match that of this github project: https://github.com/imsnif/monocle (URGENT)
- Phase 3.2 inserted after Phase 3.1: Reduce scope to Zellij floating panes for best UX (URGENT)
- Phase 5 deferred (2026-06-17): In-TUI clarification chat is nice-to-have; users can Esc, edit query, and re-trigger `??`. Phase 6 proceeds without Phase 5. Revisit after Phase 8 zero-config.
- Phase 9 added (2026-10-07): Installed-Only Command Awareness — zsh $commands handoff, installed∩catalog prompt steering, flag candidates using missing tools (from spikes 001–003).
- Phase 8 scope expanded (2026-07-31): 08-01 must fix macOS Keychain detection gap — prototype `detectProvider()` only checks credentials file, missing `/login` sessions on darwin.
- Phase 09.1 inserted after Phase 9: Provider Latency and Cancellation: effort low, stream-json, early first candidate, prewarmed claude -p, Esc aborts the model call (from debug llm-response-latency-profile) (URGENT)
- Phase 10 added (2026-10-28): Linux distro CI harness and anonymous telemetry — PR CI + distro container matrix, smoke-distro.sh PTY smoke, filtered pre-push smoke, `qq doctor`, opt-in allow-listed PostHog telemetry.
- Phase 11 added (2026-11-13): Multi-shell trigger support (bash and fish) — port `??` trigger + ink picker handoff to bash ≥5.0 (`bind -x`) and fish 4.x, from spikes 005–007.
- Phase 11 rescoped (2026-11-13): bash ships, every shared seam becomes shell-aware; Phase 12 added: fish trigger support (adapter-only on Phase 11 seams).

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- Initialization: `zsh` on macOS is the v1 shell target.
- Initialization: Claude is the first provider behind an abstraction layer.
- Initialization: Plugin/extension seams must be preserved during MVP work.
- [Phase 10] Linux CI: per-distro container matrix (test-distro + real-PTY smoke, fake `claude`) behind one required `ci-ok` check; a red smoke opens one auto-revert PR.
- [Phase 10] Telemetry is opt-in and anonymous (PostHog EU, strict allow list, no IP/GeoIP/person profile); builds ship an empty key until the user bakes one (keep-empty, 2026-10-30).
- [Phase 10] Every expect-driven smoke must opt out of the consent prompt (QQ_TELEMETRY=0); the Homebrew release smoke missed it once (fixed 80bb9d4).
- [Phase 02-intent-router-and-context-pipeline]: Intent classification remains fully synchronous and local, with no I/O or provider calls.
- [Phase 02-intent-router-and-context-pipeline]: unknown intent is reserved for empty or whitespace-only queries; all other unmatched queries fall back to general.
- [Phase 02-intent-router-and-context-pipeline]: Filesystem-keyword prompts route before generic file-path detection so rename/find requests with filenames stay out of codebase intent.
- [Phase 02-intent-router-and-context-pipeline]: Context providers now gather extras only for matching intents, preventing filesystem requests from inheriting git state.
- [Phase 02-intent-router-and-context-pipeline]: Claude prompt assembly now depends on ContextEnvelope instead of direct VCS detection in the provider.
- [Phase 02-intent-router-and-context-pipeline]: Built-in context providers now register through explicit registries and bootstrap instead of a hardcoded array.
- [Phase 06]: buildPrompt calls filterContextEnvelope before chunk extraction (defense-in-depth)
- [Phase 06]: resolveAdapter missing-adapter error references bootstrapBuiltins() for clarity
- [Phase 08]: darwin treats claude on PATH as auth-present (Keychain); false positives fail at 08-02 request time
- [Phase 08]: CLAUDE_CODE_OAUTH_TOKEN and ANTHROPIC_AUTH_TOKEN count as Claude auth without reading values
- [Phase 08]: Provider selection is pin-not-waterfall; Claude silent default; SDK-first when a usable API key exists, `claude -p` only for `/login`-only users
- [Phase 08]: Register the CLI+SDK composite as claude-cli, not raw claudeCliAdapter
- [Phase 08]: Keep the prompt as last argv with stdin ignore (accepted ps disclosure T-08-02-07)
- [Phase 08]: none/ollama/openai-key resolve to Claude default as an 08-02 bridge until 08-03 pinning
- Warm client: daemon `fetch-candidates` IPC + cached Anthropic SDK; Ink stays in the foreground client; no LaunchAgent
- [Phase 09]: 09-01: Ink Text takes no layout props; gutter and ⊘/⚠ marks use <Box flexShrink={0}> wrappers
- [Phase 09]: 09-01: handoff files commands/builtins/functions.txt are a fixed widget-client contract; zsh -f handoff median ~6-8 ms
- [Phase 09]: 09-02: lexer needed no fix; 40/40 spike cases, 25k fuzz, crafted and deep runs pass; lexHand op/redir/comment token contract locked by tests for 09-04
- [Phase 09]: 09-02: fuzz child imports src/shared/command-words.ts via Node 24 type stripping; crafted inputs keep a hard 1 s kill per child (about 180 ms typical, flake risk under heavy load)
- [Phase 09]: 09-03: steering lives only in the system prompt via buildSystemPrompt(envelope) in src/providers/steering.ts; adapters guard enforces it for every provider (D-18)
- [Phase 09]: 09-03: installed-tools chunk filters unknown catalog names daemon-side (zod transform) and is strict client-side; catalog edits need no capability bump, shape changes do
- [Phase 09]: 09-04: brace-wrap terminator check uses the last lexHand token, not string endsWith, so an escaped \; still gets its own ;
- [Phase 09]: 09-04: displayedCommand/isInstallToggled live in modal-layout.ts so the render and layout estimate share one displayed-text rule
- [Phase 09]: G-09-7 fix (09-06): render-phase candidate-arrival reset in CandidateSelect (prevCandidates) plus a serialized latest-wins Zellij resize queue; SIGWINCH /dev/tty resize wiring deliberately not done
- [Phase 09]: RESIZE_SETTLE_TIMEOUT_MS = 2000 (about 5x the slowest measured zellij action); timer unref'd, a hung action is killed and the newest waiting height spawned
- [Phase 09.1]: 09.1-08: phase OpenWolf records committed once by the gate plan; superseded claude -p advice kept as marked history; bug-270 is the live copy of the bug-206 flake
- [Phase 09.1]: G-09.1-5: CandidateSelect FILTER query starts empty; the lbuffer is header-only (supersedes 03.1 D-01/D-02); both arrival-time zero-match clears removed
- [Phase 09.1]: 09.1-09 kept the initialQuery prop name (header and layout estimator only); no run-foreground or zsh widget change
- [Phase 09.1]: CR-01: pending input snapshot (pendingInput ref + per-render renderToken) instead of an unconditional Backspace reset; keeps WR-05 empty-filter no-op
- [Phase 09.1]: CR-01 snapshot covers query, selectedIndex and installToggled so Enter/Tab/arrows act on earlier keys of the same stdin read

### Pending Todos

None yet.

### Blockers/Concerns

- TUI library choice must not compromise raw keyboard handling or shell-return behavior.
- Confidence routing quality will determine whether the product feels magical or annoying. (Deferred with Phase 5 — manual re-query is acceptable for now.)
- [Phase 9] Zellij resize queue: WR-06 (timed-out resize can still land after its successor) and WR-07 (failed resize counted as applied, later equal heights skipped) are open advisory review findings in 09-REVIEW-DISPOSITION.md.
- [Phase 10] One flaky smoke leg on main opens an auto-revert PR (PR #17 on a5bc52e, debian:13); consider retrying a failed smoke once before reverting. Review WR-01 (raw errno when config.json links into a read-only store) and IN-01..IN-12 are open advisory findings in 10-REVIEW-DISPOSITION.md.
- [Phase 10] Telemetry key not baked yet: .planning/todos/pending/2026-10-30-10-bake-telemetry-key.md.
- [Phase 9] nyquist_compliant stays false until /gsd-validate-phase 9 runs on an idle machine (bug-206 timing guards flake under load).

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 260501-qt4 | write a short node script that restart the dev server when a file changes i dont care what lib is used to watch and reload the dev server, it just needs to do it and inform me that it is doing it in a log message | 2026-05-02 | dd774e7 | [260501-qt4-write-a-short-node-script-that-restart-t](./quick/260501-qt4-write-a-short-node-script-that-restart-t/) |
| 260502-cf6 | fix the ci so the tests pass | 2026-05-02 | 0194dcc | [260502-cf6-fix-the-ci-so-the-tests-pass](./quick/260502-cf6-fix-the-ci-so-the-tests-pass/) |
| 260502-qt-modal | update UI to modal display above ?? — Modal.tsx + CandidateSelect.tsx redesign | 2026-05-02 | — | [260502-qt-modal-candidate-ui](./quick/260502-qt-modal-candidate-ui/) |
| 260506-pja | make qq initialization feel visually faster; investigate starting work on first question mark and reduce perceived latency | 2026-05-06 | — | [260506-pja-make-qq-initialization-feel-visually-fas](./quick/260506-pja-make-qq-initialization-feel-visually-fas/) |
| 260522-uat-fixes | phase-04 UAT fixes — two-row layout, FILTER label, zellij --name qq, query context header, setopt interactivecomments | 2026-05-22 | ac90c65 | — |
| 260522-tui-cleanup | unmount Ink TUI on SIGHUP/SIGTERM to clear terminal artifacts on close | 2026-05-22 | 599bb99 | [260522-tui-cleanup-on-close](./quick/260522-tui-cleanup-on-close/) |
| 260522-selection-summary | on selection: print summary above PS1, add query to history, restore query to LBUFFER | 2026-05-22 | 563b8a9 | [20260522-selection-summary-and-history](./quick/20260522-selection-summary-and-history/) |
| 260522-vfd | prototype provider detection: detectProvider() waterfall — ANTHROPIC_API_KEY → claude CLI → ollama → OPENAI_API_KEY → none | 2026-05-23 | a86159d | [260522-vfd-prototype-provider-detection](./quick/260522-vfd-prototype-provider-detection/) |
| 260528-mk1 | rename project from que-que to queque in all prose, package.json, shell/TUI display labels, and test assertions | 2026-05-28 | 492f2f6 | [260528-mk1-rename-que-que-to-queque-in-prose-write-](./quick/260528-mk1-rename-que-que-to-queque-in-prose-write-/) |
| 260529-ney | research beta release requirements: Homebrew tap formula, awesome-zsh-plugins, Zellij community (Integrations not plugin) | 2026-05-29 | f608787 | [260529-ney-explore-beta-release-requirements-for-ho](./quick/260529-ney-explore-beta-release-requirements-for-ho/) |
| 260529-ntf | implement release automation: release.yaml (beta branch + pnpm/action-setup@v4), homebrew.yml, .releaserc.json beta prerelease | 2026-05-30 | 1c0e36d | [260529-ntf-implement-release-automation-workflows-a](./quick/260529-ntf-implement-release-automation-workflows-a/) |
| 20260604-isdr | regression tests for isDirectRun symlink mismatch (bug-159): process.argv[1] realpathSync fix prevents main() being skipped on Homebrew installs | 2026-06-04 | ba24b04 | [20260604-isDirectRun-symlink-regression](./quick/20260604-isDirectRun-symlink-regression/) |
| 20260608-zellij-title-repeat | fix repeating queque title in zellij modal: add flexGrow={0} to title Box in CandidateSelect.tsx | 2026-06-08 | — | [20260608-zellij-title-repeat](./quick/20260608-zellij-title-repeat/) |
| 20260617-privacy-config | user privacy config at ~/.config/qq/config.json — merge patterns onto built-in defaults | 2026-06-17 | 7bf0799 | [20260617-privacy-config-file](./quick/20260617-privacy-config-file/) |
| 20260618-trim | remove extra whitespace at start of the command in the candidate list | 2026-06-18 | — | [20260618-candidate-command-trim](./quick/20260618-candidate-command-trim/) |
| 20260618-tail | extend selection arrow tail through wrapped command and explanation lines | 2026-06-18 | — | [20260618-selection-arrow-tail](./quick/20260618-selection-arrow-tail/) |
| 20260618-destructive-mark | yellow ⚠ footnote on destructive candidate commands and footer warning | 2026-06-18 | 0219fee | [20260618-destructive-warning-mark](./quick/20260618-destructive-warning-mark/) |
| 20260618-zellij-height | Zellij floating pane resizes to modal content, capped at QQ_PANE_HEIGHT | 2026-06-18 | — | [20260618-zellij-responsive-height](./quick/20260618-zellij-responsive-height/) |
| 20260619-nvmrc | GitHub Actions workflows use node-version-file from .nvmrc | 2026-06-19 | — | [20260619-workflows-nvmrc](./quick/20260619-workflows-nvmrc/) |
| 20260619-pnpm-builds | commit pnpm-workspace.yaml allowBuilds for esbuild/lefthook CI install | 2026-06-19 | — | [20260619-pnpm-allow-builds](./quick/20260619-pnpm-allow-builds/) |
| 261011-e43 | fix top queque › line is clipped when modal is resized in zellij | 2026-10-11 | dbcbdd7 | [261011-e43-fix-top-queque-line-is-clipped-when-moda](./quick/261011-e43-fix-top-queque-line-is-clipped-when-moda/) |
| 261011-f9o | keep the zellij modal at its full-list height while filtering instead of shrinking | 2026-10-11 | 75655cc | [261011-f9o-keep-the-zellij-modal-at-its-full-list-h](./quick/261011-f9o-keep-the-zellij-modal-at-its-full-list-h/) |
| 261011-jbh | instant first frame from the zsh widget + bundled, compile-cached client (modal no longer blank before loading) | 2026-10-11 | e8e3127 | [261011-jbh-instant-first-frame-from-the-zsh-widget-](./quick/261011-jbh-instant-first-frame-from-the-zsh-widget-/) |
| 261012-kp1 | rewrite CHANGELOG as user-facing highlights with detailed commits under details; LLM notes from the changeset at release | 2026-10-12 | 47faf6b | [261012-kp1-rewrite-changelog-md-to-user-facing-feat](./quick/261012-kp1-rewrite-changelog-md-to-user-facing-feat/) |
| 261012-nlf | fix T-09.1-14 / WR-01-r2: fail closed on any non-normal SDK or claude -p stop_reason (no prose fallback on truncated text) | 2026-10-12 | fd05184 | [261012-nlf-fix-t-09-1-14-wr-01-r2-in-src-providers-](./quick/261012-nlf-fix-t-09-1-14-wr-01-r2-in-src-providers-/) |
| 261017-4kt | Update README to match current functionality (Claude Code /login auth, key precedence, init fix, tool awareness, privacy) | 2026-10-17 | 3d0cb0a | [261017-4kt-update-the-readme-to-match-the-current-f](./quick/261017-4kt-update-the-readme-to-match-the-current-f/) |
| 261017-5q6 | Fix stale qq init command and auth guidance in help, zsh widget, Homebrew caveats, CONTRIBUTING.md | 2026-10-17 | c4583bf | [261017-5q6-fix-the-stale-init-command-in-homebrew-y](./quick/261017-5q6-fix-the-stale-init-command-in-homebrew-y/) |
| 261018-wax | Prevent Ollama and OpenAI cut-off answers (schema, 16k ceiling, one retry) and label them beta | 2026-10-18 | b37ee48 | [261018-wax-prevent-ollama-and-openai-cut-off-answer](./quick/261018-wax-prevent-ollama-and-openai-cut-off-answer/) |
| 261021-sya | Strip x-access-token credentials from changelog repository links (script + 78 existing CHANGELOG links) | 2026-10-21 | 6b3e986 | [261021-sya-fix-changelog-links-leaking-x-access-tok](./quick/261021-sya-fix-changelog-links-leaking-x-access-tok/) |
| 261030-en8 | Add README badges for CI, Nightly, Release and the six tested Linux distros | 2026-10-30 | 9155f83 | [261030-en8-add-badges-to-the-readme-for-all-the-pas](./quick/261030-en8-add-badges-to-the-readme-for-all-the-pas/) |
| 261030-fdr | Minimal README for new users; detail moved to docs/INSTALL, PROVIDERS, USAGE, PRIVACY, CONFIGURATION | 2026-10-30 | c857dbe | [261030-fdr-reformat-the-readme-minimal-move-the-res](./quick/261030-fdr-reformat-the-readme-minimal-move-the-res/) |
| 261030-tq3 | Replace a daemon from another qq build (build id in pong), add qq daemon --restart, report a silent daemon accurately | 2026-10-30 | 332b484 | [261030-tq3-restart-outdated-daemon-and-report-a-dae](./quick/261030-tq3-restart-outdated-daemon-and-report-a-dae/) |
| 261105-ix8 | Weekly tap clone stats workflow: snapshots homebrew-tap clone traffic to the stats branch, minus publishing-run clones | 2026-11-05 | 27e495e | [261105-ix8-add-a-weekly-homebrew-tap-clone-stats-wo](./quick/261105-ix8-add-a-weekly-homebrew-tap-clone-stats-wo/) |
| 261115-3qz | README support matrix: shell badges, Tests passing on row with macOS, Supported platforms table | 2026-11-15 | 7b75ddb | [261115-3qz-readme-support-matrix-shell-and-os-badge](./quick/261115-3qz-readme-support-matrix-shell-and-os-badge/) |
| 261115-4um | README: drop CI/Nightly/Release badges and the Supported platforms table; macOS bash note back in Install | 2026-11-15 | 7ec301c | [261115-4um-readme-remove-workflow-badges-and-suppor](./quick/261115-4um-readme-remove-workflow-badges-and-suppor/) |
| 36 | zsh prewarm tests poll 10 s instead of 2.5 s (pre-push flake, bug-429) | 2026-11-15 | ca22ea9 | — |
| 37 | README Install: brew steps only; npm and macOS bash notes via the INSTALL.md link | 2026-11-15 | 78d6fb7 | — |
| 38 | bump homebrew-releaser v1→v4 so the brew caveats ship | 2026-11-16 | ef26e33 | — |
| 39 | skip homebrew-releaser checksum upload (immutable releases 422) | 2026-11-17 | c73d9d6 | — |
| 40 | fix zsh prewarm test marker race (tmp + mv) | 2026-11-17 | 54896fa | — |
| 41 | readme rebrand + anatomy out-of-repo cleanup | 2026-11-17 | 6072f6f | — |
| 261117-jpp | Update notifier: daily npm check, install-aware upgrade hint, doctor row, opt-out | 2026-11-17 | 8effde0 | [261117-jpp-implement-update-notifier-per-planning-t](./quick/261117-jpp-implement-update-notifier-per-planning-t/) |
| 43 | bump MODAL_VIEWPORT_LINES 18→19 for the update hint row | 2026-11-17 | 1b2aac4 | — |
| 44 | homebrew docker smoke image node:22 → node:24 (engines floor) | 2026-11-17 | 42f226e | — |
| 45 | update hint drops the version so the command fits 80 cols | 2026-11-17 | 45f352e | — |
| 261118-ubg | Speed up and harden the release workflow: parallel brew-smoke job, Docker layer cache, apt cache, fake claude in the Homebrew smoke | 2026-11-18 | d63cebe | [261118-ubg-speed-up-and-harden-the-release-workflow](./quick/261118-ubg-speed-up-and-harden-the-release-workflow/) |
| 261118-v58 | Nightly live-cli job: real Claude Code CLI provider contract test (cold + prewarmed turn) | 2026-11-18 | 5606f73 | [261118-v58-nightly-live-cli-job-real-claude-code-cl](./quick/261118-v58-nightly-live-cli-job-real-claude-code-cl/) |
| 261201-rnc | Update notifier shows only minor/major by default; updateNotify config (all\|minor\|off) | 2026-12-01 | cabf09a | [261201-rnc-update-notifier-show-hint-only-for-minor](./quick/261201-rnc-update-notifier-show-hint-only-for-minor/) |

Last activity: 2026-11-18 - Completed quick task 261118-v58: Nightly live-cli job (real Claude Code CLI contract test, cold + prewarmed turn)

## Session Continuity

Last activity: 2026-11-15 - Completed quick task 261115-3qz: README support matrix (shell badges, Tests passing on row, Supported platforms table)

Last session: 2026-11-13T20:05:04.333Z
Stopped at: Phase 11 complete, ready to plan Phase 7
Resume file: .planning/phases/11-multi-shell-trigger-support-bash-and-fish/11-CONTEXT.md
