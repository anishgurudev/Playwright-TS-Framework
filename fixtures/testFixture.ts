/**
 * ============================================================
 * FILE: fixtures/testFixture.ts
 * ============================================================
 * PURPOSE:
 *   Defines CUSTOM FIXTURES — pre-built, injectable objects
 *   that are automatically created and cleaned up for each test.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → BaseTest.java (WebDriver setup/teardown)
 *   → TestListeners.java (lifecycle hooks: before/after test)
 *
 * WHAT IS A FIXTURE?
 *   A fixture is something a test needs to run.
 *   Playwright's built-in fixtures include:
 *     → page       (a browser tab)
 *     → browser    (the browser itself)
 *     → context    (a browser session, like an incognito window)
 *
 *   We EXTEND these with our OWN fixtures:
 *     → homePage   (pre-initialized HomePage object, already navigated)
 *     → searchPage (pre-initialized SearchPage object)
 *
 *   HOW IT WORKS FOR TESTS:
 *     JAVA:
 *       @BeforeMethod
 *       public void setUp() {
 *         driver = DriverFactory.initDriver();
 *         homePage = new HomePage(driver);
 *         homePage.open();
 *       }
 *       @Test
 *       public void testSearch(HomePage homePage) { ... }
 *
 *     PLAYWRIGHT:
 *       test('search', async ({ homePage }) => {
 *         // homePage is already created AND navigated!
 *         // setUp happened automatically via fixture.
 *       });
 *
 * WHY FIXTURES OVER BEFOREEACH?
 *   1. They're COMPOSABLE — mix and match what each test needs.
 *   2. They're REUSABLE — define once, use in any test file.
 *   3. They're LAZY — only create what the test actually uses.
 *   4. They auto-cleanup — Playwright handles teardown for you.
 *
 * SCOPE:
 *   'test'   = created fresh for each test (default) ← Use this mostly
 *   'worker' = shared across all tests in a worker process ← For expensive setup
 * ============================================================
 */

import { test as base, expect } from "@playwright/test";

// Import our page objects.
import { HomePage } from "../pages/HomePage";
import { SearchPage } from "../pages/SearchPage";

// Import config for logging.
import { logConfig } from "../config/env";

// ─── FIXTURE TYPE DEFINITION ──────────────────────────────────────
// Define the shape (interface) of our custom fixtures.
// Each property here becomes injectable in test({ homePage }) => {}
//
// TYPESCRIPT TIP:
// This is like defining a Java interface that lists all
// the "injectable" objects available to tests.

type CustomFixtures = {
  homePage: HomePage; // Pre-built HomePage, already navigated to "/"
  searchPage: SearchPage; // SearchPage object (not pre-navigated)
  authenticatedPage: HomePage; // HomePage for a logged-in user
};

// ─── EXTEND BASE TEST ─────────────────────────────────────────────
// `test` is what you import in test files.
// We create a CUSTOM `test` that has our fixtures built in.
//
// JAVA EQUIVALENT:
//   Like having a custom TestNG test runner that automatically
//   calls @BeforeMethod and @AfterMethod for you.

export const test = base.extend<CustomFixtures>({
  // ── homePage FIXTURE ────────────────────────────────────────────
  // This fixture:
  //   1. Creates a new HomePage object using the `page` from Playwright
  //   2. Navigates to the home page
  //   3. Gives it to the test via injection
  //   4. After the test, Playwright auto-closes the page
  //
  // The `{ page }` parameter is Playwright's built-in `page` fixture.
  // We're "composing" fixtures — using one fixture inside another!
  //
  // `use(homePage)` = "here's the fixture value, run the test now"
  // Code BEFORE use() = setup (like @BeforeMethod)
  // Code AFTER use() = teardown (like @AfterMethod)
  homePage: async ({ page }, use) => {
    // ── SETUP ───────────────────────────────────────────────────────
    const homePage = new HomePage(page);

    // Navigate to the home page before giving it to the test.
    await homePage.open();

    // ── INJECT INTO TEST ───────────────────────────────────────────
    // `await use(homePage)` is the pause point.
    // The test runs HERE — everything above is setup, everything below is teardown.
    await use(homePage);

    // ── TEARDOWN ───────────────────────────────────────────────────
    // Playwright automatically closes the page after the test.
    // You can add custom cleanup here if needed:
    //   - Clear localStorage: await page.evaluate(() => localStorage.clear())
    //   - Log test end: console.log('Test complete')
    // For most tests, no explicit teardown is needed!
  },

  // ── searchPage FIXTURE ──────────────────────────────────────────
  // SearchPage fixture — just creates the object, doesn't navigate.
  // (Navigation is done during the test via homePage.search() → URL changes)
  searchPage: async ({ page }, use) => {
    const searchPage = new SearchPage(page);
    // No navigation here — tests navigate to search page by searching.
    await use(searchPage);
    // Teardown: nothing to do — Playwright handles page closure.
  },

  // ── authenticatedPage FIXTURE ───────────────────────────────────
  // Example of a fixture that sets up authentication state.
  // JAVA EQUIVALENT: @BeforeMethod with login steps.
  //
  // In real projects, use Playwright's storageState to save and
  // reuse authentication cookies — much faster than logging in each time!
  authenticatedPage: async ({ page }, use) => {
    const homePage = new HomePage(page);
    await homePage.open();

    // Example: Inject authentication cookie (faster than UI login)
    // await page.context().addCookies([{
    //   name: 'auth_token',
    //   value: process.env.AUTH_TOKEN || '',
    //   domain: 'restaurantware.com',
    //   path: '/',
    // }]);

    // OR: Login via UI (slower but tests the login flow too)
    // const loginPage = new LoginPage(page);
    // await loginPage.login(testData.validEmail, process.env.TEST_PASSWORD!);

    await use(homePage);
  },
});

// ─── RE-EXPORT EXPECT ─────────────────────────────────────────────
// Re-export `expect` so test files can import everything from one place.
// Instead of: import { test } from '../fixtures/testFixture'; import { expect } from '@playwright/test';
// They can just: import { test, expect } from '../fixtures/testFixture';
export { expect };

// ─── HOOKS FOR LOGGING ────────────────────────────────────────────
// These run before/after test suites and individual tests.
// JAVA EQUIVALENT: @BeforeSuite / @BeforeTest / @AfterTest in TestNG

// This runs ONCE before ALL tests in any file that imports this fixture.
// We use it to log the active configuration.
test.beforeAll(async () => {
  logConfig(); // Print config: URL, browser, headless, retries...
});

// This runs before EACH test — log the test name for easy debugging.
// The `testInfo` object contains: title, file path, retry number, etc.
test.beforeEach(async ({}, testInfo) => {
  console.log(`\n${"─".repeat(60)}`);
  console.log(`▶ Starting test: "${testInfo.title}"`);
  console.log(`  File: ${testInfo.file}`);
  if (testInfo.retry > 0) {
    console.log(`  ⚠️  RETRY attempt: ${testInfo.retry}/${testInfo.project.retries}`);
  }
  console.log(`${"─".repeat(60)}\n`);
});

// This runs after EACH test — log result and timing.
test.afterEach(async ({}, testInfo) => {
  const status = testInfo.status === "passed" ? "✅ PASSED" : "❌ FAILED";
  const duration = (testInfo.duration / 1000).toFixed(2); // Convert ms to seconds

  console.log(`\n${"─".repeat(60)}`);
  console.log(`${status}: "${testInfo.title}" (${duration}s)`);

  // If the test failed, log where the failure happened.
  if (testInfo.status === "failed") {
    console.log(`  Error: ${testInfo.error?.message}`);
    console.log(`  Check the HTML report: npx playwright show-report`);
  }
  console.log(`${"─".repeat(60)}\n`);
});
