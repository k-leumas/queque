# Release Process

## Overview

QueQue uses **semantic-release** to automate versioning, tagging, changelog generation, and GitHub releases. This ensures consistent, predictable releases following Semantic Versioning.

## CI/CD Pipeline

Two GitHub Actions workflows work together:

### 1. **CI Workflow** (`.github/workflows/ci.yml`)

Runs on **every push and pull request** to `main`:

- Lints code with **Biome**
- Type checks with **TypeScript**
- Runs unit tests with **Vitest**
- Builds the project with **tsup**

**Failure blocks merge:** PRs cannot be merged if any check fails.

### 2. **Release Workflow** (`.github/workflows/release.yml`)

Runs only on **push to main** (after CI passes):

1. **Re-runs all CI checks** (lint, typecheck, test, build) as a safety gate
2. **Runs semantic-release** only if all checks pass
3. **Creates release** with user-facing notes (LLM highlights + collapsed commit list) and a git tag

**Safety:** Release is completely blocked if tests or builds fail.

---

## How It Works

### Trigger

Every push to `main` automatically runs:

1. CI workflow (required checks)
2. Release workflow (depends on CI success)

### Version Bumping

**semantic-release** reads your git history and analyzes commits using Conventional Commits:

- **`fix:`** → Patch version bump (`0.1.0` → `0.1.1`)
- **`feat:`** → Minor version bump (`0.1.0` → `0.2.0`)
- **`BREAKING CHANGE:`** or `feat!:` → Major version bump (`0.1.0` → `1.0.0`)

### What Gets Updated

1. **package.json** — Version field updated
2. **CHANGELOG.md** — Release notes prepended (see Changelog format below)
3. **Git tag** — New semantic version tag created (e.g., `v0.2.0`)
4. **GitHub Release** — Same notes as the changelog section for that version

### Changelog format

Each version is meant to be scanned, not read as a ticket dump:

- **Features** — how the product got better, written as outcome copy
- **Bug Fixes** — what stopped hurting in the terminal
- **Deprecations** — only when something user-facing was removed or broken; omitted otherwise

Under each of those headings, the conventional-commit list is hidden in a `<details>Detailed changes</details>` control.

`scripts/semantic-release-user-notes.ts` writes that section. It asks Claude to summarize `git log` / `git diff --stat` since the last tag (`ANTHROPIC_API_KEY` on the release job; override the model with `CHANGELOG_MODEL`). If the key is missing or the model call fails, the release still publishes with the commit list in details and no highlight bullets. A leading `## [Unreleased]` block is stripped before the new version is prepended so in-progress notes are not duplicated.

---

## Commit Message Format

Use Conventional Commits to trigger releases:

```
type(scope): subject

body

footer
```

### Types

- `feat` — New feature (triggers minor bump)
- `fix` — Bug fix (triggers patch bump)
- `docs`, `style`, `refactor`, `perf`, `test`, `chore`, `ci`, `build`, `revert` — also trigger a
  patch bump (see `releaseRules` in `.releaserc.json`). Every merge to `main` with one of these types
  ships a patch release; users are not nagged about patches (see
  [Dependency updates and release noise](#dependency-updates-and-release-noise)).

A commit whose message contains `[skip release]` does not trigger a release.

### Breaking Changes

For breaking changes, add `BREAKING CHANGE:` footer or use `!` before colon:

```
feat!: redesign shell integration protocol

BREAKING CHANGE: Shell result format changed from numeric offsets to split buffer
```

Or:

```
feat(shell)!: new result contract
```

### Examples

```bash
# Patch release (v0.1.1)
git commit -m "fix(daemon): handle socket timeout gracefully"

# Minor release (v0.2.0)
git commit -m "feat(client): add result filtering UI"

# Major release (v1.0.0)
git commit -m "feat!: change shell integration API"

# Patch release too (every type in releaseRules releases)
git commit -m "chore(deps): update dependency zod to v4.7.0"
```

---

## Dependency updates and release noise

Dependency updates ship as normal patch releases, so bug and security fixes in dependencies reach
Homebrew and npm users quickly. Users are kept from being nagged in the update notifier instead:

- **Update notifier:** by default the picker shows an update hint only when a new **minor or
  major** version exists. Patch releases install quietly with the next `brew upgrade` or
  `npm update`. Users can opt in or out with `updateNotify` in `config.json` (`"all"`, `"minor"`
  (default) or `"off"`; see [CONFIGURATION.md](CONFIGURATION.md)). `QQ_NO_UPDATE_CHECK` still turns
  the check off entirely.
- **Renovate** (`renovate.json`): runs on Monday mornings (UTC) and waits 3 days after a release
  (`minimumReleaseAge`, matching the pnpm minimum release age). Minor, patch and digest updates of
  packages at 1.0 or later are grouped into one `chore(deps)` PR that GitHub auto-merges once the
  required `ci-ok` check passes. These stay manual, each in its own PR:
  - all major updates;
  - pre-1.0 packages such as `@anthropic-ai/sdk`, where a minor bump can break;
  - release tooling (semantic-release, homebrew-releaser), which PR CI never exercises because it
    only runs during a real release;
  - the Node runtime.

### What a dependency major means for qq's version

A Renovate PR never marks an update as breaking, so a major dependency bump becomes a **patch**
release of qq. That is usually right: qq's version describes qq's own interface, not its
dependencies'. If a dependency bump changes something users see (a higher minimum Node version, a
dropped platform, changed output), retitle the PR `feat!:` or add a `BREAKING CHANGE:` footer
before merging.

### Checking a manual dependency PR

- **Build tooling** (tsup, esbuild): build `main` and the PR branch and diff `dist/`. Expect only
  helper or comment changes; anything else needs a closer look.
- **Release-only actions** (homebrew-releaser, semantic-release plugins): compare the action's
  inputs with a call that already works (for example `release.yaml` against the manual
  `homebrew.yml` fallback), and read the release notes for renamed or removed inputs.
- **Runtime and language** (Node, TypeScript): treat as a migration, not a bump. Read the
  breaking changes and run the full suite and the smoke tests.

---

## Local Development

### Run all CI checks locally

```bash
pnpm ci:check
```

This runs:

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test:run`
- `pnpm build`

If this passes locally, it will pass in CI.

### Manual release (testing)

Normally releases happen automatically. To test locally:

```bash
GITHUB_TOKEN=<your_token> pnpm release
```

---

## Workflow Diagram

```
Push to main
     ↓
  CI Workflow
  ├─ Lint ✓
  ├─ Type check ✓
  ├─ Test ✓
  └─ Build ✓
     ↓ (all pass)
 Release Workflow
  ├─ Re-run CI checks (safety gate)
  ├─ Analyze commits
  ├─ Update package.json & CHANGELOG.md
  ├─ Create git tag (v0.2.0)
  └─ Create GitHub Release
```

---

## Troubleshooting

### CI workflow failed

**Check:** GitHub Actions tab → click failed workflow → view logs

**Common issues:**

- Tests failing: Run `pnpm test:run` locally
- Lint errors: Run `pnpm lint:fix` locally
- Build errors: Run `pnpm build` locally
- Type errors: Run `pnpm typecheck` locally

### No release created, but commits were pushed

**Cause:** Commits don't follow Conventional Commits format, or CI checks failed.

**Fix:**

1. Check workflow logs for CI failures
2. Ensure commit messages start with `feat:`, `fix:`, etc.
3. Run `pnpm ci:check` locally first

### Release created with wrong version

**Cause:** semantic-release analyzed commits incorrectly.

**Fix:** Semantic-release is deterministic. Check the release workflow logs for the commit analysis output.

### Workflow permission errors

**Cause:** Release workflow needs write permissions.

**Fix:** Repository → Settings → Actions → General → Workflow permissions → set to "Read and write permissions"

---

## References

- [semantic-release docs](https://semantic-release.gitbook.io/)
- [Conventional Commits](https://www.conventionalcommits.org/)
- [Keep a Changelog](https://keepachangelog.com/)
- [Semantic Versioning](https://semver.org/)
- [GitHub Actions](https://docs.github.com/en/actions)
