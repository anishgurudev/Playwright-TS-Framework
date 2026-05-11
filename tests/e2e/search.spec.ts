/**
 * FILE: tests/e2e/search.spec.ts
 * Search Results page test suite.
 * JAVA EQUIVALENT: tests/SearchListPageTests.java
 */

import { test, expect } from '../../fixtures/testFixture';

// ─── Helper: navigate to search results ──────────────────────────────────

async function goToSearch(
  homePage:   import('../../pages/HomePage').HomePage,
  searchPage: import('../../pages/SearchPage').SearchPage,
  keyword:    string
): Promise<void> {
  await homePage.search(keyword);
  await searchPage.waitForResultsToLoad();
}

// ─── Search Results suite ─────────────────────────────────────────────────

test.describe('Search Results Page', () => {

  // ── Results display ────────────────────────────────────────────────────

  test.describe('Results Display', () => {

    test('valid search returns results', async ({ homePage, searchPage }) => {
      await goToSearch(homePage, searchPage, 'plates');
      expect(await searchPage.getResultCount()).toBeGreaterThan(0);
    });

    test('results have title and price', async ({ homePage, searchPage }) => {
      await goToSearch(homePage, searchPage, 'cups');
      const products = await searchPage.getAllProductInfo();
      test.skip(products.length === 0, 'No products for cups');
      for (const p of products) {
        expect(p.title, `Product #${p.index} title`).not.toBe('');
        expect(p.price, `Product #${p.index} price`).not.toBe('');
      }
    });

    test('invalid search shows no results', async ({ homePage, searchPage, page }) => {
      await homePage.search('xyzzy123notaproduct');
      await page.waitForLoadState('domcontentloaded');
      const noResults = await searchPage.isNoResultsMessageVisible();
      const count     = await searchPage.getResultCount();
      expect(noResults || count === 0, 'Expected no results').toBeTruthy();
    });

  });

  // ── Sorting ────────────────────────────────────────────────────────────

  test.describe('Sorting', () => {

    test('sort by price ascending orders results correctly', async ({ homePage, searchPage }) => {
      await goToSearch(homePage, searchPage, 'plates');
      const count = await searchPage.getResultCount();
      test.skip(count < 2, 'Need at least 2 products to verify sort');
      await searchPage.sortBy('price-asc');
      expect(await searchPage.areResultsSortedByPriceAscending()).toBeTruthy();
    });

    const sortScenarios = [
      { sortBy: 'price-asc'  as const, label: 'price ascending'  },
      { sortBy: 'price-desc' as const, label: 'price descending' },
    ];

    for (const s of sortScenarios) {
      test(`sort by ${s.label} does not break the page`, async ({ homePage, searchPage }) => {
        await goToSearch(homePage, searchPage, 'plates');
        await searchPage.sortBy(s.sortBy);
        expect(await searchPage.getResultCount()).toBeGreaterThan(0);
      });
    }

  });

  // ── Product interactions ───────────────────────────────────────────────

  test.describe('Product Interactions', () => {

    test('clicking a product opens detail page', async ({ homePage, searchPage, page }) => {
      await goToSearch(homePage, searchPage, 'plates');
      test.skip((await searchPage.getResultCount()) === 0, 'No results');
      await searchPage.clickProductByIndex(1);
      await expect(page).toHaveURL(/product|item|detail|\d+/i);
    });

  });

  // ── Pagination ─────────────────────────────────────────────────────────

  test.describe('Pagination', () => {

    test('next page loads different results', async ({ homePage, searchPage }) => {
      await goToSearch(homePage, searchPage, 'plate');
      test.skip(!(await searchPage.isPaginationVisible()), 'Only one page of results');

      const page1 = await searchPage.getAllProductInfo();
      await searchPage.goToNextPage();
      const page2 = await searchPage.getAllProductInfo();

      expect(page2.length).toBeGreaterThan(0);
      if (page1.length > 0 && page2.length > 0) {
        expect(page2[0]?.title).not.toBe(page1[0]?.title);
      }
    });

  });

});
