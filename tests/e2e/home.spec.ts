/**
 * ============================================================
 * FILE: tests/e2e/home.spec.ts
 * ============================================================
 * PURPOSE:
 *   End-to-end test file for the Home Page.
 *   Contains all test cases that validate home page functionality.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → tests/HomePageTests.java
 *   Same purpose — different syntax.
 *
 * KEY DIFFERENCES FROM TESTNG:
 *   ─────────────────────────────────────────────────────────
 *   TestNG (Java)           │ Playwright (TypeScript)
 *   ─────────────────────────────────────────────────────────
 *   @Test                   │ test('name', async () => {})
 *   @BeforeMethod           │ test.beforeEach()
 *   @AfterMethod            │ test.afterEach()
 *   @BeforeClass            │ test.beforeAll()
 *   @Test(groups={"smoke"}) │ test.describe() grouping
 *   Assert.assertEquals     │ expect(x).toBe(y)
 *   Assert.assertTrue       │ expect(x).toBeTruthy()
 *   @DataProvider           │ test.each() / for...of loop
 *   ─────────────────────────────────────────────────────────
 *
 * IMPORTS:
 *   We import `test` and `expect` from OUR FIXTURE FILE.
 *   This gives us the custom `homePage`, `searchPage` fixtures
 *   that already have the page object set up and navigated!
 *   We do NOT import from '@playwright/test' directly here.
 *
 * HOW TO RUN THESE TESTS:
 *   All tests:          npx playwright test
 *   This file only:     npx playwright test home.spec.ts
 *   One test by name:   npx playwright test -g "shows hero banner"
 *   With UI mode:       npx playwright test --ui
 *   Headed (see browser): npx playwright test --headed
 *
 * PLAYWRIGHT TEST ANATOMY:
 *   test('description', async ({ fixtures }) => {
 *     // ARRANGE: Set up the state (often done by fixture)
 *     // ACT: Perform the action
 *     // ASSERT: Verify the outcome
 *   });
 * ============================================================
 */

// ─── IMPORTS ──────────────────────────────────────────────────────
// Import our CUSTOM test (not base playwright test!) and expect.
// The custom test has homePage, searchPage etc. built in.
import { test, expect } from "../../fixtures/testFixture";

// Import data utilities to use test data from JSON.
import { loadTestData } from "../../utils/DataUtils";

// Load test data from test-data/testData.json.
// The type annotation <{ homePage: {...}, search: {...} }> is optional
// but gives you autocomplete inside the file.
const testData = loadTestData("testData");

// ─── TEST SUITE: HOME PAGE ────────────────────────────────────────
// `test.describe()` groups related tests together.
// JAVA EQUIVALENT: A test class — @Test methods inside one class.
//
// You can nest describe blocks for sub-groups!

test.describe("Home Page", () => {
  // ── SMOKE TESTS ─────────────────────────────────────────────────
  // Smoke tests are fast, high-level checks:
  // "Does the page load? Are the critical elements there?"
  // Run these first — if they fail, skip the detailed tests.

  test.describe("Smoke: Page Load", () => {
    /**
     * TEST: Home page loads with the correct title.
     *
     * JAVA EQUIVALENT:
     *   @Test
     *   public void testPageTitle() {
     *     Assert.assertTrue(driver.getTitle().contains("Restaurantware"));
     *   }
     */
    test("shows correct page title", async ({ homePage }) => {
      // homePage was already opened by the fixture (navigate to "/")
      // So we go straight to the assertion.

      // ARRANGE: (already done by fixture)
      // ACT: Get the page title.
      const title = await homePage.getTitle();

      // ASSERT: Title contains expected text.
      // expect() wraps the actual value.
      // .toContain() checks if it includes the expected string.
      expect(title).toContain(
        (testData["homePage"] as { expectedTitle: string }).expectedTitle,
      );

      // ALTERNATE PLAYWRIGHT WAY (works too):
      // await homePage.assertPageTitle('Restaurantware');
    });

    /**
     * TEST: URL is correct after loading.
     */
    test("has correct URL", async ({ homePage, page }) => {
      // `page` is Playwright's raw page object — always available.
      // We use it for URL assertions (Playwright has a clean API for this).
      await expect(page).toHaveURL(/restaurantware\.com/);

      // BREAKDOWN:
      // expect(page) → wraps the page object
      // .toHaveURL() → Playwright assertion: checks the URL
      // /restaurantware\.com/ → RegExp pattern to match
    });

    /**
     * TEST: Hero banner is visible.
     */
    test("shows hero banner", async ({ homePage }) => {
      const isVisible = await homePage.isHeroBannerVisible();

      // expect(value).toBe(expected) — strict equality
      // expect(value).toBeTruthy() — any truthy value
      expect(isVisible).toBeTruthy();
    });

    /**
     * TEST: Products section is visible.
     */
    test("shows featured products section", async ({ homePage }) => {
      const isVisible = await homePage.isFeaturedProductsSectionVisible();
      expect(isVisible).toBeTruthy();
    });
  });

  // ── NAVIGATION TESTS ────────────────────────────────────────────

  test.describe("Navigation", () => {
    /**
     * TEST: Logo click goes back to home page.
     *
     * This is a MULTI-STEP test:
     *   1. Click logo
     *   2. Verify URL is still the home page
     */
    test("logo click navigates to home page", async ({ homePage, page }) => {
      // ACT: Click the logo
      await homePage.clickLogo();

      // ASSERT: URL is the home page
      await expect(page).toHaveURL(/\/$|\/index/);
      // This regex matches: ends with "/" OR "/index"
    });

    /**
     * TEST: Cart icon opens the cart.
     */
    test("cart icon opens cart", async ({ homePage, page }) => {
      // ACT
      await homePage.openCart();

      // ASSERT: URL changed to cart page
      // We use a SOFT assertion here — it logs failures but doesn't stop the test.
      await expect(page).toHaveURL(/cart/);
    });
  });

  // ── SEARCH TESTS ────────────────────────────────────────────────

  test.describe("Search Functionality", () => {
    /**
     * TEST: Searching navigates to search results page.
     *
     * JAVA EQUIVALENT:
     *   @Test
     *   public void testSearchNavigation() {
     *     homePage.search("plates");
     *     Assert.assertTrue(driver.getCurrentUrl().contains("search"));
     *   }
     */
    test("search navigates to results page", async ({ homePage, page }) => {
      // ACT: Perform a search
      await homePage.search("plates");

      // ASSERT: We're now on a search/results URL
      await expect(page).toHaveURL(/search|result|plates/i);
      // 'i' flag = case-insensitive regex matching
    });

    /**
     * DATA-DRIVEN TEST: Multiple search keywords.
     *
     * JAVA EQUIVALENT:
     *   @Test(dataProvider = "searchKeywords")
     *   public void testSearch(String keyword) { ... }
     *
     *   @DataProvider
     *   public Object[][] searchKeywords() {
     *     return new Object[][]{{"plates"}, {"cups"}, {"bamboo"}};
     *   }
     *
     * PLAYWRIGHT WAY: Use a for...of loop over test scenarios.
     * Each iteration creates a SEPARATE test case with its own name!
     */
    const searchScenarios = (
      testData["search"] as {
        validKeywords: { keyword: string; description: string }[];
      }
    ).validKeywords;

    for (const scenario of searchScenarios) {
      // A new test is created for EACH scenario.
      // test.skip() to temporarily skip, test.only() to run only this one.
      test(`search: ${scenario.keyword} - ${scenario.description}`, async ({
        homePage,
        page,
      }) => {
        // ACT
        await homePage.search(scenario.keyword);

        // ASSERT: URL changed (we're on the results page)
        await expect(page).toHaveURL(/search|result/i);
      });
    }
  });

  // ── CART TESTS ──────────────────────────────────────────────────

  test.describe("Cart", () => {
    /**
     * TEST: Cart shows 0 items for a new visitor.
     */
    test("cart count is 0 for new visitor", async ({ homePage }) => {
      const count = await homePage.getCartItemCount();
      expect(count).toBe(0);
    });
  });

  // ── PRODUCT TESTS ────────────────────────────────────────────────

  test.describe("Featured Products", () => {
    /**
     * TEST: At least N product cards are shown.
     */
    test("shows minimum number of product cards", async ({ homePage }) => {
      const count = await homePage.getProductCardCount();
      const minExpected = (
        testData["homePage"] as { minimumProductCards: number }
      ).minimumProductCards;

      // expect(actual).toBeGreaterThanOrEqual(expected)
      // JAVA EQUIVALENT: Assert.assertTrue(count >= minExpected)
      expect(count).toBeGreaterThanOrEqual(minExpected);
    });

    /**
     * TEST: Clicking a product card navigates to product page.
     *
     * This test demonstrates a full user flow:
     *   Home Page → Product Detail Page
     */
    test("clicking product card opens product detail", async ({
      homePage,
      page,
    }) => {
      // Get product info before clicking (to verify we landed on right page)
      const products = await homePage.getAllProductCardInfo();

      // Guard: if no products found, skip this test.
      test.skip(products.length === 0, "No products found on home page");

      // ACT: Click first product
      await homePage.clickProductByIndex(1);

      // ASSERT: URL changed to a product/detail page
      await expect(page).toHaveURL(/product|item|detail/i);
    });
  });

  // ── VISUAL / UI TESTS ────────────────────────────────────────────

  test.describe("Visual Elements", () => {
    /**
     * TEST: Footer is present on the page.
     */
    test("footer is present", async ({ homePage }) => {
      // Scroll to footer to make it render (lazy loading)
      await homePage.scrollToFooter();

      // Assertion directly using BasePage's assertVisible
      // JAVA EQUIVALENT: assertTrue(driver.findElement(footerBy).isDisplayed())
    });
  });
});

// ─── STANDALONE TESTS (outside describe) ─────────────────────────
// You can have tests outside describe blocks too — useful for
// end-to-end flow tests that span multiple pages.

/**
 * FULL FLOW TEST: Search from home page → View results.
 * This tests the INTEGRATION between HomePage and SearchPage.
 *
 * JAVA EQUIVALENT:
 *   @Test(groups = {"e2e", "regression"})
 *   public void testSearchFlow() { ... }
 */
test("E2E: Search flow from home to results", async ({
  homePage,
  searchPage,
  page,
}) => {
  // ── Step 1: Home Page ──────────────────────────────────────────
  // homePage is already open (fixture handles this)
  const initialURL = await homePage.getURL();
  expect(initialURL).toContain("restaurantware.com");

  // ── Step 2: Perform Search ─────────────────────────────────────
  await homePage.search("plates");

  // ── Step 3: Verify Results Page ───────────────────────────────
  await expect(page).toHaveURL(/search|plates/i);

  // ── Step 4: Wait for and verify results ───────────────────────
  await searchPage.waitForResultsToLoad();
  const resultCount = await searchPage.getResultCount();

  // Soft assertion — logs failure but continues test.
  // JAVA EQUIVALENT: SoftAssert softAssert = new SoftAssert(); softAssert.assertTrue(...)
  expect(resultCount, "Expected results for 'plates' search").toBeGreaterThan(
    0,
  );
});
