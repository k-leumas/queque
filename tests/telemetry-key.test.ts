import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// tsup.config.ts is not imported (it runs tsup's defineConfig and git at load time), so the
// committed key is read as text.
const CONFIG = readFileSync(resolve(__dirname, '..', 'tsup.config.ts'), 'utf8');

describe('baked PostHog project key', () => {
  it('is declared exactly once', () => {
    expect(CONFIG.match(/^export const POSTHOG_PROJECT_KEY = '([^']*)';$/gm)).toHaveLength(1);
  });

  it('is empty or a public phc_ project key, never a personal phx_ key', () => {
    const key = /^export const POSTHOG_PROJECT_KEY = '([^']*)';$/m.exec(CONFIG)?.[1];
    expect(key).toMatch(/^(?:|phc_[A-Za-z0-9_]+)$/);
  });

  it('is what the build defines as __QUEQUE_TELEMETRY_KEY__', () => {
    expect(CONFIG).toContain('__QUEQUE_TELEMETRY_KEY__: JSON.stringify(POSTHOG_PROJECT_KEY)');
  });
});
