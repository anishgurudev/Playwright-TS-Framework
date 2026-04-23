/**
 * ============================================================
 * FILE: config/env.ts
 * ============================================================
 * PURPOSE:
 *   Reads configuration settings and exposes them as a typed
 *   object for use across the framework.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → ConfigReader.java
 *   Just like ConfigReader reads config.properties and provides
 *   getBrowser(), getURL(), getImplicitWait() methods, this file
 *   reads config.json and provides a strongly-typed `config` object.
 *
 * WHY TYPESCRIPT OVER JAVA HERE:
 *   In Java, you had to manually parse Properties files.
 *   In TypeScript, we import JSON directly — it's built in!
 *   TypeScript also gives us type-safety: if you mistype
 *   `config.baesURL` instead of `config.baseURL`, it's a
 *   compile error, not a runtime bug.
 *
 * USAGE EXAMPLE:
 *   import { config } from './config/env';
 *   console.log(config.baseURL); // "https://www.example.com"
 * ============================================================
 */

// Import the JSON config file directly.
// TypeScript can import JSON natively — no extra parsing needed.
import rawConfig from "./config.json";

// ─── TYPE DEFINITIONS ─────────────────────────────────────────────
// We define EXACTLY what shape our config object should have.
// This is like a Java interface/POJO — it enforces structure.
// If config.json is missing a required field, TypeScript will warn you.

type Environment = "production" | "staging" | "development";
// The | means "or" — this field can only be one of these three values.

type Browser = "chromium" | "firefox" | "webkit";
// Restricts browser to only valid Playwright browsers.

interface FrameworkConfig {
  baseURL: string; // The root URL of the app under test
  browser: Browser; // Which browser to use
  headless: boolean; // Run with/without UI
  retries: number; // How many times to retry failed tests
  workers: number; // Parallel execution threads
  env: Environment; // Which environment we're testing
  implicitWait: number; // Default wait time in milliseconds
  screenshotOnFailure: boolean; // Auto-screenshot on test failure
}

// ─── ENVIRONMENT OVERRIDE ─────────────────────────────────────────
// In real projects, you run tests against different environments:
//   → Development: your local machine
//   → Staging: pre-production server
//   → Production: live site
//
// We allow overriding the config via ENVIRONMENT VARIABLES.
// This is essential for CI/CD (Jenkins, GitHub Actions):
//   BASE_URL=https://staging.example.com npx playwright test
//
// process.env is a Node.js built-in that reads system env variables.

const envOverrides: Partial<FrameworkConfig> = {
  // If BASE_URL env var is set, use it. Otherwise use config.json value.
  baseURL: process.env["BASE_URL"] || rawConfig.baseURL,

  // If BROWSER env var is set, use it. Defaults to 'chromium'.
  browser: (process.env["BROWSER"] as Browser) || rawConfig.browser,

  // If HEADLESS env var is set, parse it as boolean. 'true' → true.
  headless:
    process.env["HEADLESS"] !== undefined
      ? process.env["HEADLESS"] === "true"
      : rawConfig.headless,

  // CI environments (like Jenkins) set CI=true automatically.
  // In CI, we want more retries for stability.
  retries: process.env["CI"] ? 2 : rawConfig.retries,
};

// ─── FINAL CONFIG EXPORT ──────────────────────────────────────────
// Merge rawConfig with any env variable overrides.
// The spread operator (...) copies all properties.
// envOverrides comes SECOND so it takes priority over rawConfig.
//
// JAVA EQUIVALENT:
//   Like having ConfigReader.java check system properties first,
//   then fall back to config.properties values.
export const config: FrameworkConfig = {
  ...rawConfig, // Start with everything from config.json
  ...envOverrides, // Override with any env vars that were set
};

// ─── HELPER: Log current config at startup ────────────────────────
// Useful for debugging — prints the active config when tests start.
// Call this from your test fixture if needed.
export function logConfig(): void {
  console.log("\n📋 Active Framework Configuration:");
  console.log(`   🌐 Base URL  : ${config.baseURL}`);
  console.log(`   🖥️  Browser  : ${config.browser}`);
  console.log(`   👻 Headless  : ${config.headless}`);
  console.log(`   🔄 Retries   : ${config.retries}`);
  console.log(`   ⚡ Workers   : ${config.workers}`);
  console.log(`   🌍 Env       : ${config.env}\n`);
}
