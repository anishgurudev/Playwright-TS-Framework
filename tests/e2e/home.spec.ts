/**
 * FILE: tests/e2e/home.spec.ts
 * Home Page test suite.
 * JAVA EQUIVALENT: tests/HomePageTests.java
 *
 * Import from OUR fixture — not @playwright/test directly.
 * This gives us homePage + searchPage + self-healing for free.
 */

import { test, expect } from '../../fixtures/testFixture';
import { loadTestData }  from '../../utils/DataUtils';

const testData = loadTestData('testData');

// ─── Home Page suite ──────────────────────────────────────────────────────

test.describe('Home Page', () => {

  // ── Smoke tests ────────────────────────────────────────────────────────

  test.describe('Smoke: Page Load', () => {

    test('shows correct page title', async ({ homePage }) => {
      const title = await homePage.getTitle();
      const expectedTitle = (testData['homePage'] as { expectedTitle: string }).expectedTitle;
      expect(title).toContain(expectedTitle);
    });

    test('has correct URL', async ({ homePage, page }) => {
      // homePage fixture navigates to the site — page is no longer about:blank
      void homePage; // fixture used for side-effect (navigation) only
      await expect(page).toHaveURL(/restaurantware\.com/);
    });

    test('shows hero banner', async ({ homePage }) => {
      expect(await homePage.isHeroBannerVisible()).toBeTruthy();
    });

    test('shows featured products section', async ({ homePage }) => {
      expect(await homePage.isFeaturedProductsSectionVisible()).toBeTruthy();
    });

  });

  // ── Navigation ─────────────────────────────────────────────────────────

  test.describe('Navigation', () => {

    test('logo click stays on home page', async ({ homePage, page }) => {
      await homePage.clickLogo();
      await expect(page).toHaveURL(/\/$|restaurantware\.com\/?$/);
    });

  });

  // ── Search ─────────────────────────────────────────────────────────────

  test.describe('Search', () => {

    test('search navigates to results page', async ({ homePage, page }) => {
      await homePage.search('plates');
      await expect(page).toHaveURL(/search|result|plates/i);
    });

    // Data-driven: one test per keyword
    const keywords = (testData['search'] as {
      validKeywords: { keyword: string; description: string }[]
    }).validKeywords;

    for (const scenario of keywords) {
      test(`search: ${scenario.keyword} — ${scenario.description}`, async ({ homePage, page }) => {
        await homePage.search(scenario.keyword);
        await expect(page).toHaveURL(/search|result/i);
      });
    }

  });

  // ── Cart ───────────────────────────────────────────────────────────────

  test.describe('Cart', () => {

    test('cart count is 0 for new visitor', async ({ homePage }) => {
      expect(await homePage.getCartItemCount()).toBe(0);
    });

  });

  // ── Products ───────────────────────────────────────────────────────────

  test.describe('Products', () => {

    test('shows minimum number of product cards', async ({ homePage }) => {
      const count = await homePage.getProductCardCount();
      const min   = (testData['homePage'] as { minimumProductCards: number }).minimumProductCards;
      expect(count).toBeGreaterThanOrEqual(min);
    });

    test('clicking product card opens detail page', async ({ homePage, page }) => {
      const products = await homePage.getAllProductCardInfo();
      test.skip(products.length === 0, 'No products on home page');
      await homePage.clickProductByIndex(1);
      await expect(page).toHaveURL(/product|item|detail|\d+/i);
    });

  });

});

// ─── E2E flow test ────────────────────────────────────────────────────────

test('E2E: Search flow from home to results', async ({ homePage, searchPage, page }) => {
  // Home page loaded
  await expect(page).toHaveURL(/restaurantware\.com/);

  // Search
  await homePage.search('plates');
  await expect(page).toHaveURL(/search|plates/i);

  // Results
  await searchPage.waitForResultsToLoad();
  const count = await searchPage.getResultCount();
  expect(count, "Expected results for 'plates'").toBeGreaterThan(0);
});
