/**
 * ============================================================
 * FILE: playwright.config.ts
 * ============================================================
 * PURPOSE:
 *   This is the HEART of the Playwright framework.
 *   It controls HOW tests run — which browsers, how many
 *   parallel workers, timeouts, retries, reporters, and more.
 *
 * EQUIVALENT IN MY JAVA FRAMEWORK:
 *   → testng.xml + DriverFactory.java combined.
 *   testng.xml defines which tests to run and browser params.
 *   DriverFactory sets up the browser.
 *   Here, ONE file does both jobs.
 *
 * HOW IT WORKS:
 *   When you run `npx playwright test`, Playwright reads this
 *   file first before running any test. Think of it as the
 *   "control room" of your entire test suite.
 * ============================================================
 */

import { defineConfig, devices } from "@playwright/test";

// We import our custom environment config (like config.properties in Java)
import { config } from "./config/env";

export default defineConfig({
  // ─── TEST DISCOVERY ──────────────────────────────────────────
  // Playwright looks for test files inside the "tests" directory.
  // Pattern: any file ending in .spec.ts is treated as a test file.
  // JAVA EQUIVALENT: <test> tags in testng.xml pointing to test classes
  testDir: "./tests",

  // ─── TIMEOUT SETTINGS ────────────────────────────────────────
  // Global timeout for each individual test (in milliseconds).
  // If a test takes longer than this, it's marked as FAILED.
  // 30_000 = 30 seconds. (The underscore is just for readability.)
  timeout: 30_000,

  // Timeout for "expect" assertions (e.g., expect(locator).toBeVisible())
  // This is separate from the test timeout.
  expect: {
    timeout: 10_000, // 10 seconds for assertions to pass
  },

  // ─── RETRY LOGIC ─────────────────────────────────────────────
  // If a test fails, Playwright will retry it this many times.
  // JAVA EQUIVALENT: RetryAnalyzer.java + maxRetry in config.properties
  // retries: 0 in development (you want instant feedback)
  // retries: 2 in CI (you want stability over speed)
  retries: config.retries,

  // ─── PARALLEL EXECUTION ──────────────────────────────────────
  // Number of parallel worker threads.
  // JAVA EQUIVALENT: parallel="tests" attribute in testng.xml
  // 'undefined' = Playwright picks automatically based on your CPU cores
  workers: config.workers,

  // ─── REPORTERS ───────────────────────────────────────────────
  // Controls what kind of test report is generated.
  // JAVA EQUIVALENT: ExtentReports + TestListeners.java
  reporter: [
    // 'list' prints each test result in the terminal as tests run.
    ["list"],["allure-playwright",{outputFolder:"reports"}],

    // 'html' generates a beautiful HTML report in the 'reports/' folder.
    // open: 'never' means it won't auto-open the browser after tests.
    // Change to 'on-failure' to auto-open when tests fail.
    ["html", { outputFolder: "reports/html-report", open: "never" }],

    // 'json' generates a machine-readable report — useful for CI/CD pipelines
    // (e.g., Jenkins parsing test results).
    ["json", { outputFile: "reports/json-report/results.json" }],
  ],

  // ─── SHARED SETTINGS FOR ALL TESTS ───────────────────────────
  // These settings apply to EVERY test unless overridden in a specific project.
  use: {
    // Base URL: When you call page.goto('/products'), Playwright prepends this.
    // JAVA EQUIVALENT: getURL() in ConfigReader.java
    baseURL: config.baseURL,

    // Take a screenshot automatically when a test FAILS.
    // JAVA EQUIVALENT: ScreenshotUtil.java called inside TestListeners.java
    // Options: 'off' | 'on' | 'only-on-failure'
    screenshot: "only-on-failure",

    // Record a video of the test browser session.
    // 'retain-on-failure' = only keeps the video if the test fails.
    // This is MUCH more powerful than screenshots for debugging!
    // video: "retain-on-failure",

    // Record a full trace (network, console, screenshots, actions).
    // You can view traces using: npx playwright show-trace trace.zip
    // JAVA EQUIVALENT: Nothing directly equivalent — this is Playwright-exclusive!
    trace: "retain-on-failure",

    // headless: true = browser runs in background (no UI window pops up).
    // headless: false = you can SEE the browser running tests (great for debugging).
    // JAVA EQUIVALENT: headless=False in config.properties
    headless: config.headless,

    // How long to wait for navigation (page.goto, page.click, etc.)
    navigationTimeout: 30_000,

    // How long to wait for actions like click, fill, etc.
    actionTimeout: 15_000,
  },

  // ─── BROWSER PROJECTS ────────────────────────────────────────
  // Each "project" is a browser + device combination.
  // JAVA EQUIVALENT: Parameterized browser in testng.xml
  // You can run tests on multiple browsers simultaneously!
  projects: [
    {
      name: "chromium", // Nickname for this project
      use: { ...devices["Desktop Chrome"] }, // Uses Chrome settings
    },

    // Uncomment these to run on Firefox and Safari too:
    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },
    // {
    //   name: 'webkit',
    //   use: { ...devices['Desktop Safari'] },
    // },

    // Mobile testing — Playwright can simulate real mobile devices!
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
  ],

  // ─── OUTPUT FOLDER ───────────────────────────────────────────
  // Where Playwright stores test artifacts (screenshots, videos, traces).
  outputDir: "test-results/",
});
