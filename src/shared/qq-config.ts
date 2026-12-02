import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { z } from 'zod';

/** Built-in sensitive path patterns — always applied; user config adds more. */
export const DEFAULT_SENSITIVE_PATH_PATTERNS = [
  '\\.env',
  'credentials',
  '\\.pem$',
  'id_rsa',
  '\\.ssh/',
  '\\.aws/',
  'secret',
] as const;

/** Keys redacted from debug logs unless QQ_DEBUG_VERBOSE=1. */
export const DEFAULT_REDACT_LOG_KEYS = ['lbuffer', 'rbuffer', 'queryText', 'request'] as const;

/** Destructive command patterns for warn-only UI badges. */
export const DEFAULT_DESTRUCTIVE_COMMAND_PATTERNS = [
  '\\brm\\s+(-?-?\\w+)?\\b',
  '\\bsudo\\b',
  '\\bchmod\\s+-R\\b',
  '>\\s*/dev/',
  '\\bcurl\\b[^\\n|]*\\|\\s*sh\\b',
  '\\bwget\\b[^\\n|]*\\|\\s*sh\\b',
] as const;

const privacyConfigSchema = z
  .object({
    sensitivePathPatterns: z.array(z.string()).optional(),
    redactLogKeys: z.array(z.string()).optional(),
    allowFileRead: z.boolean().optional(),
    useGitignore: z
      .boolean()
      .optional()
      .describe(
        'Not yet implemented — this config option will enable gitignore-based filtering in the future. Placeholder only.',
      ),
  })
  .optional();

const safetyConfigSchema = z
  .object({
    destructiveCommandPatterns: z.array(z.string()).optional(),
  })
  .optional();

/** `claude --help` effort levels (also the SDK OutputConfig values). */
export const EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

export type Effort = (typeof EFFORT_LEVELS)[number];

/** Default effort for Claude turns (D-01). */
export const DEFAULT_EFFORT: Effort = 'low';

/**
 * Trimmed, case-insensitive effort level. An invalid value becomes undefined (then
 * DEFAULT_EFFORT) instead of failing the whole file, which would also drop the privacy
 * and safety patterns. QueQue validates it because Claude Code only warns on stderr for
 * an unknown `--effort` value and silently uses the account default (`xhigh`).
 */
const effortSchema = z
  .preprocess(
    (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
    z.enum(EFFORT_LEVELS),
  )
  .optional()
  .catch(undefined);

/** Which new qq releases show the `??` update line (quick 261201-rnc). */
export const UPDATE_NOTIFY_LEVELS = ['all', 'minor', 'off'] as const;

export type UpdateNotify = (typeof UPDATE_NOTIFY_LEVELS)[number];

/** Default update level: a new minor or major release shows the line, a patch does not. */
export const DEFAULT_UPDATE_NOTIFY: UpdateNotify = 'minor';

/**
 * Trimmed, case-insensitive update level: `all` shows the `??` update line for any newer qq,
 * `minor` only for a new minor or major release, `off` never. An invalid value becomes
 * undefined (then DEFAULT_UPDATE_NOTIFY) instead of failing the whole file, which would also
 * drop the privacy and safety patterns. Same rule as effort: an allow list with a lenient
 * fallback.
 */
const updateNotifySchema = z
  .preprocess(
    (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
    z.enum(UPDATE_NOTIFY_LEVELS),
  )
  .optional()
  .catch(undefined);

/**
 * The anonymous telemetry consent block (phase 10, D-06, D-09). It is read and written
 * only by src/shared/telemetry-config.ts, uncached; the cached loader below ignores it.
 */
export const telemetryConfigSchema = z.object({
  enabled: z.boolean().optional(),
  asked: z.boolean().optional(),
  installId: z.uuid().optional(),
});

export const qqConfigFileSchema = z.object({
  effort: effortSchema,
  updateNotify: updateNotifySchema,
  privacy: privacyConfigSchema,
  safety: safetyConfigSchema,
  // A malformed telemetry block becomes undefined instead of failing the whole file, which
  // would also drop the privacy, safety and effort keys (same lenient rule as effort).
  telemetry: telemetryConfigSchema.optional().catch(undefined),
});

export type QqConfigFile = z.infer<typeof qqConfigFileSchema>;

export interface ResolvedQqConfig {
  sensitivePathRegexes: RegExp[];
  redactLogKeys: Set<string>;
  allowFileRead: boolean;
  destructiveCommandRegexes: RegExp[];
  effort: Effort;
  updateNotify: UpdateNotify;
}

let cachedConfig: ResolvedQqConfig | null = null;

/**
 * Returns the default config file path: ~/.config/qq/config.json.
 * Override with QQ_CONFIG_FILE for tests or custom installs.
 *
 * IN-14: like providerPinPath(), an empty or whitespace-only override counts as unset
 * (never `??`, which would read `''`, fall back to the defaults and silently drop the
 * user's extra privacy patterns). A relative override is resolved against the home
 * directory, explicitly, so the daemon (which runs in `~`) and the foreground client in
 * any other directory read the same file.
 *
 * IN-19: a leading `~/` (a quoted `QQ_CONFIG_FILE='~/qq.json'`, which the shell does not
 * expand) means the home directory, as the user meant. Without this it resolved to
 * `$HOME/~/qq.json`, a missing file read as `{}`, which silently dropped the user's extra
 * privacy patterns.
 */
export function defaultConfigPath(): string {
  const override = process.env.QQ_CONFIG_FILE?.trim();
  if (!override) {
    return join(homedir(), '.config', 'qq', 'config.json');
  }
  const expanded = override.startsWith('~/') ? join(homedir(), override.slice(2)) : override;
  return isAbsolute(expanded) ? expanded : resolve(homedir(), expanded);
}

/** Maximum length for user-supplied regex patterns in config.json. */
export const MAX_PATTERN_LENGTH = 256;

/**
 * Compiles string patterns to RegExp instances; skips invalid or oversized patterns.
 */
export function compilePatterns(patterns: readonly string[]): RegExp[] {
  const compiled: RegExp[] = [];

  for (const source of patterns) {
    if (source.length > MAX_PATTERN_LENGTH) {
      continue;
    }

    try {
      compiled.push(new RegExp(source, 'i'));
    } catch {
      // Invalid user patterns are ignored — built-in defaults still apply.
    }
  }

  return compiled;
}

function envFlagEnabled(name: string): boolean {
  const value = process.env[name];
  return value === '1' || value === 'true';
}

function readConfigFile(): QqConfigFile {
  const configPath = defaultConfigPath();

  let raw: string;
  try {
    raw = readFileSync(configPath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      return {};
    }
    // fs unavailable (e.g. mocked in tests) — fall back quietly.
    return {};
  }

  try {
    return qqConfigFileSchema.parse(JSON.parse(raw));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`queque: ignoring invalid config at ${configPath}: ${message}`);
    return {};
  }
}

/**
 * Merges built-in defaults, ~/.config/qq/config.json, and env overrides.
 * Built-in sensitive patterns are never removed — user config only adds patterns.
 */
export function loadQqConfig(): ResolvedQqConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const file = readConfigFile();

  const sensitivePatterns = [
    ...DEFAULT_SENSITIVE_PATH_PATTERNS,
    ...(file.privacy?.sensitivePathPatterns ?? []),
  ];

  const redactKeys = [...DEFAULT_REDACT_LOG_KEYS, ...(file.privacy?.redactLogKeys ?? [])];

  const destructivePatterns = [
    ...DEFAULT_DESTRUCTIVE_COMMAND_PATTERNS,
    ...(file.safety?.destructiveCommandPatterns ?? []),
  ];

  const allowFileRead =
    envFlagEnabled('QQ_ALLOW_FILE_READ') || (file.privacy?.allowFileRead ?? false);

  cachedConfig = {
    sensitivePathRegexes: compilePatterns(sensitivePatterns),
    redactLogKeys: new Set(redactKeys),
    allowFileRead,
    destructiveCommandRegexes: compilePatterns(destructivePatterns),
    effort: file.effort ?? DEFAULT_EFFORT,
    updateNotify: file.updateNotify ?? DEFAULT_UPDATE_NOTIFY,
  };

  return cachedConfig;
}

/**
 * The effort level for Claude turns: config.json `effort`, else `low` (D-01). The config
 * is cached per process, so a daemon picks up a change only after it restarts.
 */
export function resolveEffort(): Effort {
  return loadQqConfig().effort;
}

/**
 * @internal For test isolation only — do not call in production code.
 */
export function resetQqConfigCache(): void {
  cachedConfig = null;
}
