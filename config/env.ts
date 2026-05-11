/**
 * ============================================================
 * FILE: config/env.ts
 * ============================================================
 * PURPOSE:
 *   Single source of truth for ALL runtime configuration.
 *   Loads .env secrets first, then merges with config.json,
 *   then applies CLI/environment variable overrides.
 *
 * LOAD ORDER (later = higher priority):
 *   1. config.json defaults
 *   2. .env file  (GROQ_API_KEY, BASE_URL, etc.)
 *   3. process.env overrides  (CI=true, HEADLESS=true, etc.)
 *
 * JAVA EQUIVALENT:
 *   ConfigReader.java reading config.properties + System.getenv()
 *   But here ALL config — browser, AI, healing — lives in ONE place.
 * ============================================================
 */

// dotenv.config() reads the .env file and loads values into process.env.
// MUST be called BEFORE reading any process.env.GROQ_API_KEY etc.
//
// ⚠️  WHY EXPLICIT PATH?
//   dotenv.config() with no arguments looks for .env in process.cwd()
//   (wherever Node.js was launched from). This is unreliable when
//   Playwright launches workers from different working directories.
//
//   Using path.resolve(__dirname, '../.env') gives an ABSOLUTE path
//   relative to THIS FILE's location (config/env.ts → project root).
//   This works regardless of where `npx playwright test` is run from.
import * as path   from 'path';
import * as dotenv from 'dotenv';

const envPath = path.resolve(__dirname, '../.env');
const result  = dotenv.config({ path: envPath });

if (result.error) {
  // .env file not found — not a crash, just a warning.
  // Developers may rely on shell environment variables instead.
  console.warn(
    `\n⚠️  Could not load .env file from: ${envPath}` +
    `\n   Create it by copying: cp .env.example .env` +
    `\n   Then add your GROQ_API_KEY.\n`
  );
}

import rawConfig from './config.json';

// ─── TYPE DEFINITIONS ─────────────────────────────────────────────────────

type Environment = 'production' | 'staging' | 'development';
type Browser     = 'chromium'  | 'firefox'  | 'webkit';

/** Core browser / runner settings */
interface BrowserConfig {
  baseURL:              string;
  browser:              Browser;
  headless:             boolean;
  retries:              number;
  workers:              number;
  env:                  Environment;
  implicitWait:         number;
  screenshotOnFailure:  boolean;
}

/** Groq AI QA Agent settings */
interface AIAgentConfig {
  apiKey:           string;   // From GROQ_API_KEY in .env — never in config.json
  model:            string;
  maxTokens:        number;
  temperature:      number;
  requestTimeoutMs: number;
  maxRetries:       number;
}

/** Self-healing loop settings */
interface SelfHealingConfig {
  enabled:        boolean;
  maxCandidates:  number;
  retryAttempts:  number;
  retryDelayMs:   number;
  storeFile:      string;
  fallbackChain: {
    enabled:    boolean;
    strategies: string[];
  };
  reporting: {
    logHealingAttempts:  boolean;
    logStoredSelectors:  boolean;
    attachHealingReport: boolean;
  };
}

/** The complete framework config exposed to callers */
export interface FrameworkConfig {
  browser:     BrowserConfig;
  aiAgent:     AIAgentConfig;
  selfHealing: SelfHealingConfig;
}

// ─── GROQ API KEY VALIDATION ──────────────────────────────────────────────
// Read GROQ_API_KEY from process.env (set by dotenv from .env file).
// We do NOT throw here — GroqClient.ts throws lazily only when AI is needed.
// This lets the framework run normally for non-AI tests without a key.
const groqApiKey = process.env['GROQ_API_KEY'] ?? '';

if (!groqApiKey && process.env['NODE_ENV'] !== 'test') {
  console.warn(
    '\n⚠️  GROQ_API_KEY is not set in your .env file.\n' +
    '   Self-healing AI suggestions will be disabled.\n' +
    '   Fallback chain healing still works without a key.\n' +
    '   Get a free key at: https://console.groq.com\n'
  );
}

// ─── BUILD FINAL CONFIG ───────────────────────────────────────────────────

const rawAI      = rawConfig.aiAgent;
const rawHealing = rawConfig.selfHealing;

export const config: FrameworkConfig = {

  // ── Browser / runner settings ────────────────────────────────────────
  browser: {
    baseURL:  process.env['BASE_URL']  ?? rawConfig.baseURL,
    browser: (process.env['BROWSER']  ?? rawConfig.browser) as Browser,
    headless: process.env['HEADLESS'] !== undefined
      ? process.env['HEADLESS'] === 'true'
      : rawConfig.headless,

    // CI=true (set automatically by GitHub Actions / Jenkins) → retries=2
    retries: process.env['CI'] ? 2 : rawConfig.retries,
    workers: rawConfig.workers,
    env:     rawConfig.env as Environment,

    implicitWait:        rawConfig.implicitWait,
    screenshotOnFailure: rawConfig.screenshotOnFailure,
  },

  // ── AI QA Agent (Groq) ───────────────────────────────────────────────
  // API key comes ONLY from .env — never hardcoded, never in config.json
  aiAgent: {
    apiKey:           groqApiKey,
    model:            process.env['GROQ_MODEL']  ?? rawAI.model,
    maxTokens:        rawAI.maxTokens,
    temperature:      rawAI.temperature,
    requestTimeoutMs: rawAI.requestTimeoutMs,
    maxRetries:       rawAI.maxRetries,
  },

  // ── Self-Healing settings ────────────────────────────────────────────
  selfHealing: {
    // Allow disabling healing via env var — useful for CI baseline runs
    enabled: process.env['HEALING_ENABLED'] !== undefined
      ? process.env['HEALING_ENABLED'] === 'true'
      : rawHealing.enabled,

    maxCandidates: parseInt(process.env['HEALING_MAX_CANDIDATES'] ?? '', 10)
      || rawHealing.maxCandidates,

    retryAttempts: parseInt(process.env['HEALING_RETRY_ATTEMPTS'] ?? '', 10)
      || rawHealing.retryAttempts,

    retryDelayMs: rawHealing.retryDelayMs,
    storeFile:    rawHealing.storeFile,

    fallbackChain: {
      enabled:    rawHealing.fallbackChain.enabled,
      strategies: rawHealing.fallbackChain.strategies,
    },

    reporting: {
      logHealingAttempts:  rawHealing.reporting.logHealingAttempts,
      logStoredSelectors:  rawHealing.reporting.logStoredSelectors,
      attachHealingReport: rawHealing.reporting.attachHealingReport,
    },
  },
};

// ─── CONVENIENCE ACCESSORS ────────────────────────────────────────────────
// Shorthand exports so callers don't always destructure the full config.
// Usage:  import { browserConfig, aiConfig, healingConfig } from './config/env';

export const browserConfig  = config.browser;
export const aiConfig       = config.aiAgent;
export const healingConfig  = config.selfHealing;

// ─── STARTUP LOGGER ───────────────────────────────────────────────────────
export function logConfig(): void {
  console.log('\n📋 Active Framework Configuration:');
  console.log(`   🌐 Base URL       : ${config.browser.baseURL}`);
  console.log(`   🖥️  Browser        : ${config.browser.browser}`);
  console.log(`   👻 Headless       : ${config.browser.headless}`);
  console.log(`   🔄 Retries        : ${config.browser.retries}`);
  console.log(`   ⚡ Workers        : ${config.browser.workers}`);
  console.log(`   🌍 Env            : ${config.browser.env}`);
  console.log(`   🤖 AI Model       : ${config.aiAgent.model}`);
  console.log(`   🔑 Groq Key       : ${config.aiAgent.apiKey ? '✅ set' : '❌ not set'}`);
  console.log(`   🩹 Self-Healing   : ${config.selfHealing.enabled ? '✅ enabled' : '❌ disabled'}`);
  console.log(`   📦 Selector Store : ${config.selfHealing.storeFile}\n`);
}
