/**
 * FILE: pages/SearchPage.ts
 * Page Object for the Search Results / Product List page.
 * JAVA EQUIVALENT: pages/SearchListPage.java
 */

import { type Page } from '@playwright/test';
import { BasePage }            from '../base/BasePage';
import { SearchPageLocators }  from '../locators/SearchPageLocators';
import { retryAction }         from '../utils/RetryUtils';

type SortOption = 'relevance' | 'price-asc' | 'price-desc' | 'newest' | 'bestseller';

interface ProductSearchResult { title: string; price: string; index: number; }

export class SearchPage extends BasePage {

  private readonly searchInput;
  private readonly resultsCountText;
  private readonly noResultsMessage;
  private readonly productGrid;
  private readonly productItems;
  private readonly sortDropdown;
  private readonly pagination;
  private readonly nextPageButton;

  constructor(page: Page) {
    super(page);
    this.searchInput      = this.locate(SearchPageLocators.searchInput);
    this.resultsCountText = this.locate(SearchPageLocators.resultsCountText);
    this.noResultsMessage = this.locate(SearchPageLocators.noResultsMessage);
    this.productGrid      = this.locate(SearchPageLocators.productGrid);
    this.productItems     = this.locate(SearchPageLocators.productItems);
    this.sortDropdown     = this.locate(SearchPageLocators.sortDropdown);
    this.pagination       = this.locate(SearchPageLocators.pagination);
    this.nextPageButton   = this.locate(SearchPageLocators.nextPageButton);
  }

  // ── Wait ─────────────────────────────────────────────────────────────

  async waitForResultsToLoad(): Promise<void> {
    this.logger.info('Waiting for search results...');
    await this.waitUtils.waitForVisible(this.productGrid);
    try { await this.waitUtils.waitForCount(this.productItems, 1); }
    catch { this.logger.info('No products — may be a no-results page.'); }
    this.logger.info('✓ Results loaded.');
  }

  // ── Search ───────────────────────────────────────────────────────────

  async refineSearch(keyword: string): Promise<void> {
    await this.actionUtils.fill(this.searchInput, keyword, 'Search Input');
    await this.actionUtils.pressKey(this.searchInput, 'Enter');
    await this.waitForResultsToLoad();
  }

  // ── Results data ─────────────────────────────────────────────────────

  async getResultCount(): Promise<number> {
    return this.actionUtils.count(this.productItems);
  }

  async isNoResultsMessageVisible(): Promise<boolean> {
    return this.actionUtils.isVisible(this.noResultsMessage);
  }

  async getAllProductInfo(): Promise<ProductSearchResult[]> {
    await this.waitForResultsToLoad();
    const count   = await this.productItems.count();
    const results: ProductSearchResult[] = [];
    for (let i = 0; i < count; i++) {
      const item    = this.productItems.nth(i);
      const titleEl = item.locator(SearchPageLocators.productTitle);
      const priceEl = item.locator(SearchPageLocators.productPrice);
      const title   = ((await titleEl.textContent()) ?? '').trim();
      const price   = ((await priceEl.textContent()) ?? '').trim();
      results.push({ title, price, index: i + 1 });
    }
    return results;
  }

  async findProductByName(name: string): Promise<ProductSearchResult | null> {
    const all = await this.getAllProductInfo();
    return all.find(p => p.title.toLowerCase().includes(name.toLowerCase())) ?? null;
  }

  // ── Product clicks ───────────────────────────────────────────────────

  async clickProductByName(name: string): Promise<void> {
    const loc = this.locate(SearchPageLocators.productByName(name));
    await this.actionUtils.scrollIntoView(loc, name);
    await this.actionUtils.click(loc, `Product: ${name}`);
    await this.waitUtils.waitForPageLoad();
  }

  async clickProductByIndex(index: number): Promise<void> {
    const item = this.productItems.nth(index - 1);
    await this.actionUtils.scrollIntoView(item, `Product #${index}`);
    await this.actionUtils.click(item, `Product Card #${index}`);
    await this.waitUtils.waitForPageLoad();
  }

  async addProductToCart(index: number): Promise<void> {
    const item = this.productItems.nth(index - 1);
    const btn  = item.locator(SearchPageLocators.addToCartButton);
    await this.actionUtils.scrollIntoView(btn, `Add to Cart #${index}`);
    await this.actionUtils.click(btn, `Add to Cart #${index}`);
  }

  // ── Sort & filter ────────────────────────────────────────────────────

  async sortBy(option: SortOption): Promise<void> {
    await this.actionUtils.selectByValue(this.sortDropdown, option, 'Sort Dropdown');
    await this.waitForResultsToLoad();
  }

  async areResultsSortedByPriceAscending(): Promise<boolean> {
    const products = await this.getAllProductInfo();
    if (products.length < 2) return true;
    const prices   = products.map(p => parseFloat(p.price.replace(/[$,\s]/g, '')));
    for (let i = 1; i < prices.length; i++) {
      if ((prices[i] ?? 0) < (prices[i - 1] ?? 0)) return false;
    }
    return true;
  }

  // ── Pagination ───────────────────────────────────────────────────────

  async isPaginationVisible(): Promise<boolean> {
    return this.actionUtils.isVisible(this.pagination);
  }

  async goToNextPage(): Promise<void> {
    if (!(await this.actionUtils.isEnabled(this.nextPageButton))) {
      throw new Error('Next page button is disabled — already on last page.');
    }
    await this.actionUtils.click(this.nextPageButton, 'Next Page');
    await this.waitForResultsToLoad();
  }

  async goToPage(pageNumber: number): Promise<void> {
    const btn = this.locate(SearchPageLocators.pageNumberButton(pageNumber));
    await this.actionUtils.click(btn, `Page ${pageNumber}`);
    await this.waitForResultsToLoad();
  }

  // ── Retry wrapped ────────────────────────────────────────────────────

  async getResultCountWithRetry(): Promise<number> {
    return retryAction(
      async () => {
        const count = await this.getResultCount();
        if (count === 0) throw new Error('No results yet');
        return count;
      },
      'get non-zero result count', 5, 1000
    );
  }
}
