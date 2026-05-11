/*
 * FILE: playwright.config.ts
 * Framework control room — browsers, timeouts, reporters.
 *
 * CONFIG PRIORITY (highest → lowest):
 *   1. Environment variables  (CI overrides, .env file)
 *   2. config.json defaults   (your committed framework settings)
 * 
 */

import { defineConfig, devices } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path   from 'path';

// Load .env with absolute path so it works regardless of cwd
dotenv.config({ path: path.resolve(__dirname, '.env') });

// Read config.json as the source of defaults.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cfg = require('./config/config.json') as {
  baseURL:  string;
  headless: boolean;
  retries:  number;
  workers:  number;
};

// ── Helper: resolve a value from env var OR config.json default ──────────
// Only overrides with env var when the env var is EXPLICITLY set.
function envBool(key: string, fallback: boolean): boolean {
  const val = process.env[key];
  if (val === undefined) return fallback;   // not set → use config.json
  return val.toLowerCase() === 'true';
}

function envInt(key: string, fallback: number): number {
  const val = process.env[key];
  if (val === undefined) return fallback;
  const n = parseInt(val, 10);
  return isNaN(n) ? fallback : n;
}

// ── Resolved values ────────────────────────────────────────────────────────
const BASE_URL = process.env['BASE_URL'] ?? cfg.baseURL;
const HEADLESS = envBool('HEADLESS', cfg.headless);
// In CI (GitHub Actions / Jenkins set CI=true automatically):
//   - force headless regardless of config.json
//   - use 2 retries for stability
const IS_CI    = process.env['CI'] === 'true';
const RETRIES  = IS_CI ? 2        : envInt('RETRIES', cfg.retries);
const WORKERS  = IS_CI ? 2        : envInt('WORKERS', cfg.workers);
const HEADLESS_FINAL = IS_CI ? true : HEADLESS;

export default defineConfig({

  // ── Test discovery ────────────────────────────────────────────────────
  testDir: './tests',

  // ── Global timeouts ───────────────────────────────────────────────────
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },

  // ── Retry & parallelism ───────────────────────────────────────────────
  retries:       RETRIES,
  workers:       WORKERS,
  fullyParallel: true,   // sequential within a file — safer for e-commerce state

  // ── Reporters ─────────────────────────────────────────────────────────
  reporter: [
    ['list'], ["allure-playwright"],
    ['html', { outputFolder: 'reports/html-report', open: 'never' }],
    ['json', { outputFile:   'reports/json-report/results.json'   }],
  ],

  // ── Shared browser settings ───────────────────────────────────────────
  use: {
    baseURL:   BASE_URL,
    headless:  HEADLESS_FINAL,

    screenshot: 'only-on-failure',
    video:      'retain-on-failure',
    trace:      'retain-on-failure',

    navigationTimeout: 30_000,
    actionTimeout:     15_000,
  },

  // ── Browser projects ──────────────────────────────────────────────────
  projects: [
    {
      name: 'chromium',
      use:  { ...devices['Desktop Chrome'] },
    },
    // { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    // { name: 'webkit',  use: { ...devices['Desktop Safari']  } },
  ],

  // ── Artifacts ─────────────────────────────────────────────────────────
  outputDir: 'test-results/',
});
