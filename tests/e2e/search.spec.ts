/**
 * ============================================================
 * FILE: tests/e2e/search.spec.ts
 * ============================================================
 * PURPOSE:
 *   End-to-end tests for the Search Results / Product List page.
 *   Tests search results, filtering, sorting, and pagination.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → tests/SearchListPageTests.java
 *
 * This file shows:
 *   → Testing with two fixtures simultaneously (homePage + searchPage)
 *   → Data-driven tests from testData.json
 *   → Edge case testing (no results, invalid input)
 *   → Chained assertions (multiple expects in one test)
 * ============================================================
 */

import { test, expect } from "../../fixtures/testFixture";
import { loadTestData } from "../../utils/DataUtils";

const testData = loadTestData("testData");

// ─── HELPER: Navigate to search results ──────────────────────────
// This is a shared setup step used by multiple tests.
// In Java: you'd use @BeforeMethod to run this before each test.
// In Playwright: we use a helper function + call it in each test.
// (Alternative: create a searchResultsPage fixture that pre-navigates.)
async function navigateToSearchResults(
  homePage: import("../../pages/HomePage").HomePage,
  searchPage: import("../../pages/SearchPage").SearchPage,
  keyword: string
): Promise<void> {
  await homePage.search(keyword);
  await searchPage.waitForResultsToLoad();
}

// ─── TEST SUITE: SEARCH PAGE ──────────────────────────────────────
test.describe("Search Results Page", () => {
  // ── RESULTS DISPLAY TESTS ──────────────────────────────────────
  test.describe("Results Display", () => {
    /**
     * TEST: Valid search shows results.
     */
    test("valid search returns results", async ({ homePage, searchPage }) => {
      // ARRANGE + ACT: search and wait
      await navigateToSearchResults(homePage, searchPage, "plates");

      // ASSERT: at least 1 result shown
      const count = await searchPage.getResultCount();
      expect(count).toBeGreaterThan(0);
    });

    /**
     * TEST: Results contain expected products.
     * Demonstrates extracting and inspecting list data.
     */
    test("results have title and price for each product", async ({
      homePage,
      searchPage,
    }) => {
      await navigateToSearchResults(homePage, searchPage, "cups");

      const products = await searchPage.getAllProductInfo();

      // Guard: skip if no products found
      test.skip(products.length === 0, "No products found for 'cups'");

      // Check EACH product has a non-empty title and price.
      // JAVA EQUIVALENT: for (ProductInfo p : products) { Assert.assertFalse(p.title.isEmpty()); }
      for (const product of products) {
        expect(product.title, `Product #${product.index} should have title`).not.toBe("");
        expect(product.price, `Product #${product.index} should have price`).not.toBe("");
      }
    });

    /**
     * TEST: Invalid/nonsense search shows no results message.
     * EDGE CASE: What happens when nothing matches?
     *
     * JAVA EQUIVALENT: @Test negative test case
     */
    test("invalid search shows no-results message", async ({
      homePage,
      searchPage,
      page,
    }) => {
      const invalidKeyword = "xyzzy123notaproduct";

      // ACT
      await homePage.search(invalidKeyword);

      // Wait briefly for the page to settle.
      await page.waitForLoadState("domcontentloaded");

      // ASSERT: Either no results message is shown OR result count is 0
      // We use OR logic because different sites handle it differently.
      const noResultsShown = await searchPage.isNoResultsMessageVisible();
      const resultCount = await searchPage.getResultCount();

      // At least one of these conditions should be true:
      // JAVA EQUIVALENT: Assert.assertTrue(noResultsShown || resultCount == 0)
      expect(
        noResultsShown || resultCount === 0,
        "Expected no results for invalid search term"
      ).toBeTruthy();
    });
  });

  // ── SORT TESTS ────────────────────────────────────────────────
  test.describe("Sorting", () => {
    /**
     * TEST: Sort by price ascending works correctly.
     * Verifies that products are actually ordered by price!
     */
    test("sort by price ascending orders results correctly", async ({
      homePage,
      searchPage,
    }) => {
      await navigateToSearchResults(homePage, searchPage, "plates");

      // Guard: Need multiple products to verify sort order.
      const count = await searchPage.getResultCount();
      test.skip(count < 2, "Need at least 2 products to verify sort order");

      // ACT: Sort by price ascending
      await searchPage.sortBy("price-asc");

      // ASSERT: Products are ordered cheapest to most expensive
      const isSorted = await searchPage.areResultsSortedByPriceAscending();
      expect(isSorted, "Products should be sorted price low to high").toBeTruthy();
    });

    /**
     * DATA-DRIVEN SORT TEST: Test multiple sort options.
     * JAVA EQUIVALENT: @Test with @DataProvider for sort options.
     */
    const sortScenarios = (
      testData["search"] as {
        sortScenarios: { sortBy: string; description: string }[];
      }
    ).sortScenarios;

    for (const scenario of sortScenarios) {
      test(`sort: ${scenario.description} does not break the page`, async ({
        homePage,
        searchPage,
      }) => {
        await navigateToSearchResults(homePage, searchPage, "plates");

        // ACT: Apply this sort
        await searchPage.sortBy(
          scenario.sortBy as Parameters<typeof searchPage.sortBy>[0]
        );

        // ASSERT: Page still shows results after sorting (basic sanity check)
        const count = await searchPage.getResultCount();
        expect(count, `Sort "${scenario.description}" should return results`).toBeGreaterThan(0);
      });
    }
  });

  // ── PRODUCT INTERACTION TESTS ─────────────────────────────────
  test.describe("Product Interactions", () => {
    /**
     * TEST: Clicking a product navigates to the detail page.
     *
     * JAVA EQUIVALENT:
     *   @Test
     *   public void testProductClickNavigation() {
     *     searchPage.clickProductByIndex(1);
     *     Assert.assertTrue(driver.getCurrentUrl().contains("product"));
     *   }
     */
    test("clicking a product card opens product detail page", async ({
      homePage,
      searchPage,
      page,
    }) => {
      await navigateToSearchResults(homePage, searchPage, "plates");

      const count = await searchPage.getResultCount();
      test.skip(count === 0, "No products to click");

      // ACT: Click first product
      await searchPage.clickProductByName("plate");

      // ASSERT: URL changed to product page
      // Note: we use a flexible regex because product URL structure varies
      await expect(page).toHaveURL(/product|item|detail|\d+/i);
    });
  });

  // ── PAGINATION TESTS ──────────────────────────────────────────
  test.describe("Pagination", () => {
    /**
     * TEST: If pagination exists, next page works.
     * We SKIP this test if there's only one page.
     *
     * JAVA EQUIVALENT: @Test with conditional skip logic.
     */
    test("next page loads new results", async ({
      homePage,
      searchPage,
    }) => {
      // Search for something with lots of results
      await navigateToSearchResults(homePage, searchPage, "plate");

      // Skip if only one page of results
      const hasPagination = await searchPage.isPaginationVisible();
      test.skip(!hasPagination, "Only one page of results — pagination not visible");

      // Get products on page 1
      const page1Products = await searchPage.getAllProductInfo();

      // ACT: Go to next page
      await searchPage.goToNextPage();

      // ASSERT: New products loaded (different from page 1)
      const page2Products = await searchPage.getAllProductInfo();

      // The first product on page 2 should be different from page 1
      // (unless there's really weird data — hence the flexible assertion)
      expect(page2Products.length).toBeGreaterThan(0);

      if (page1Products.length > 0 && page2Products.length > 0) {
        // Pages should have different content
        expect(page2Products[0]?.title).not.toBe(page1Products[0]?.title);
      }
    });
  });
});
