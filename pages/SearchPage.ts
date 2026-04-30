/**
 * ============================================================
 * FILE: pages/SearchPage.ts
 * ============================================================
 * PURPOSE:
 *   Page Object for the Search Results / Product List page.
 *   Contains all interactions and data getters for this page.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → pages/SearchListPage.java
 *
 * THIS PAGE DEMONSTRATES:
 *   → Working with LISTS of elements (multiple products)
 *   → Dynamic locators (locating element by runtime value)
 *   → Pagination interactions
 *   → Filter/sort interactions
 *   → Waiting for network-driven content updates
 * ============================================================
 */

import { type Page } from "@playwright/test";
import { BasePage } from "../base/BasePage";
import { SearchPageLocators } from "../locators/SearchPageLocators";
import { retryAction } from "../utils/RetryUtils";

// ─── TYPES ────────────────────────────────────────────────────────

type SortOption =
  | "relevance"
  | "price-asc"
  | "price-desc"
  | "newest"
  | "bestseller";

interface ProductSearchResult {
  title: string;
  price: string;
  index: number;
}

// ─── SearchPage CLASS ─────────────────────────────────────────────
export class SearchPage extends BasePage {
  // ── LOCATOR PROPERTIES ──────────────────────────────────────────
  private readonly searchInput;
  private readonly searchSubmit;
  private readonly resultsCountText;
  private readonly noResultsMessage;
  private readonly productGrid;
  private readonly productItems;
  private readonly sortDropdown;
  private readonly filterSection;
  private readonly pagination;
  private readonly nextPageButton;

  constructor(page: Page) {
    super(page);

    this.searchInput = this.locate(SearchPageLocators.searchInput);
    this.searchSubmit = this.locate(SearchPageLocators.searchSubmit);
    this.resultsCountText = this.locate(SearchPageLocators.resultsCountText);
    this.noResultsMessage = this.locate(SearchPageLocators.noResultsMessage);
    this.productGrid = this.locate(SearchPageLocators.productGrid);
    this.productItems = this.locate(SearchPageLocators.productItems);
    this.sortDropdown = this.locate(SearchPageLocators.sortDropdown);
    this.filterSection = this.locate(SearchPageLocators.filterSection);
    this.pagination = this.locate(SearchPageLocators.pagination);
    this.nextPageButton = this.locate(SearchPageLocators.nextPageButton);
  }

  // ─── WAIT FOR RESULTS ─────────────────────────────────────────

  /**
   * Wait until search results are loaded and visible.
   * Call this after any action that triggers a results update
   * (new search, applying filter, changing sort).
   *
   * JAVA EQUIVALENT:
   *   wait.until(ExpectedConditions.visibilityOfElementLocated(productGridBy));
   */
  async waitForResultsToLoad(): Promise<void> {
    this.logger.info("Waiting for search results to load...");

    // Wait for the product grid container to appear.
    await this.waitUtils.waitForVisible(this.productGrid.first());

    // Wait for at least ONE product item — grid might render before products.
    // This prevents asserting on an empty grid!
    try {
      await this.waitUtils.waitForCount(this.productItems, 1);
    } catch {
      // It's OK if no products appear — might be a "no results" scenario.
      this.logger.info("No product items found — might be a no-results page.");
    }

    this.logger.info("✓ Search results loaded.");
  }

  // ─── SEARCH ACTIONS ───────────────────────────────────────────

  /**
   * Perform a new search from within the search results page.
   * The search bar also appears on the results page.
   *
   * @param keyword - New search term
   */
  async refineSearch(keyword: string): Promise<void> {
    this.logger.info(`Refining search with: "${keyword}"`);

    await this.actionUtils.fill(this.searchInput, keyword, "Search Input");
    await this.actionUtils.pressKey(this.searchInput, "Enter");
    await this.waitForResultsToLoad();

    this.logger.info(`✓ Search refined to: "${keyword}"`);
  }

  // ─── RESULTS DATA GETTERS ─────────────────────────────────────

  /**
   * Get the number of search results shown.
   *
   * JAVA EQUIVALENT:
   *   List<WebElement> items = driver.findElements(productItemsLocator);
   *   return items.size();
   *
   * @returns Count of visible product cards.
   */
  async getResultCount(): Promise<number> {
    const count = await this.actionUtils.count(this.productItems);
    this.logger.info(`Result count: ${count}`);
    return count;
  }

  /**
   * Check if the "no results" message is displayed.
   * Use for testing edge cases: searching for nonsense terms.
   */
  async isNoResultsMessageVisible(): Promise<boolean> {
    return await this.actionUtils.isVisible(this.noResultsMessage);
  }

  /**
   * Get all product info from the current results page.
   * Returns array of { title, price, index } for each product.
   *
   * JAVA EQUIVALENT:
   *   List<WebElement> items = driver.findElements(productItemsBy);
   *   // Then loop and extract data from each item.
   */
  async getAllProductInfo(): Promise<ProductSearchResult[]> {
    this.logger.info("Extracting all product info from results page...");

    await this.waitForResultsToLoad();

    const count = await this.productItems.count();
    const results: ProductSearchResult[] = [];

    for (let i = 0; i < count; i++) {
      // Get the Nth product item — 0-based index with .nth()
      // JAVA EQUIVALENT: items.get(i)
      const item = this.productItems.nth(i);

      // Locate title and price WITHIN this specific card.
      // JAVA EQUIVALENT: item.findElement(titleBy)
      const titleEl = item.locator(SearchPageLocators.productTitle);
      const priceEl = item.locator(SearchPageLocators.productPrice);

      const title = ((await titleEl.textContent()) ?? "").trim();
      const price = ((await priceEl.textContent()) ?? "").trim();

      results.push({ title, price, index: i + 1 });
    }

    this.logger.info(`✓ Extracted ${results.length} product results.`);
    return results;
  }

  /**
   * Find a specific product by name and get its info.
   * Returns null if not found.
   *
   * @param productName - Name to search for (case-insensitive partial match)
   */
  async findProductByName(
    productName: string
  ): Promise<ProductSearchResult | null> {
    const allProducts = await this.getAllProductInfo();

    const found = allProducts.find((p) =>
      p.title.toLowerCase().includes(productName.toLowerCase())
    );

    if (found) {
      this.logger.info(`Found product: "${found.title}" at index ${found.index}`);
    } else {
      this.logger.warn(`Product not found: "${productName}"`);
    }

    return found ?? null;
  }

  /**
   * Click on a product by its NAME.
   * Demonstrates dynamic locator usage.
   *
   * @param productName - Exact product name to click
   */
  async clickProductByName(productName: string): Promise<void> {
    this.logger.info(`Clicking product: "${productName}"`);

    // Dynamic locator: SearchPageLocators.productByName() is a FUNCTION
    // that returns a CSS selector string with the name baked in.
    // JAVA EQUIVALENT: By.cssSelector(String.format(locatorTemplate, name))
    const dynamicLocator = this.locate(
      SearchPageLocators.productByName(productName)
    );

    await this.actionUtils.scrollIntoView(dynamicLocator, productName);
    await this.actionUtils.click(dynamicLocator, `Product: ${productName}`);
    await this.waitUtils.waitForPageLoad();
  }

  /**
   * Click "Add to Cart" for the product at a specific index.
   * @param index - 1-based product index
   */
  async addProductToCart(index: number): Promise<void> {
    this.logger.info(`Adding product #${index} to cart...`);

    const item = this.productItems.nth(index - 1);
    const addToCartBtn = item.locator(SearchPageLocators.addToCartButton);

    await this.actionUtils.scrollIntoView(addToCartBtn, `Add to Cart #${index}`);
    await this.actionUtils.click(addToCartBtn, `Add to Cart button #${index}`);

    // Wait for the cart update (usually an API call happens here).
    // The page might show a loading spinner — wait for it.
    this.logger.info(`✓ Add to cart clicked for product #${index}`);
  }

  // ─── SORT & FILTER ────────────────────────────────────────────

  /**
   * Sort the results by a given option.
   *
   * JAVA EQUIVALENT:
   *   Select sortSelect = new Select(sortDropdown);
   *   sortSelect.selectByValue(sortOption);
   *
   * @param sortOption - Sort option value
   */
  async sortBy(sortOption: SortOption): Promise<void> {
    this.logger.info(`Sorting results by: ${sortOption}`);

    await this.actionUtils.selectByValue(
      this.sortDropdown,
      sortOption,
      "Sort Dropdown"
    );

    // After sorting, the results reload — wait for them.
    await this.waitForResultsToLoad();

    this.logger.info(`✓ Results sorted by: ${sortOption}`);
  }

  /**
   * Verify results are sorted by price (ascending).
   * Extracts prices, parses to numbers, checks order.
   *
   * @returns true if prices are in ascending order
   */
  async areResultsSortedByPriceAscending(): Promise<boolean> {
    const products = await this.getAllProductInfo();

    if (products.length < 2) return true; // Can't compare with < 2 products.

    const prices = products.map((p) => {
      // Parse "$12.99" → 12.99
      // Remove "$", ",", spaces — then convert to float.
      const cleaned = p.price.replace(/[$,\s]/g, "");
      return parseFloat(cleaned);
    });

    this.logger.info(`Prices extracted: ${prices.join(", ")}`);

    // Check each price is >= the previous one.
    for (let i = 1; i < prices.length; i++) {
      if ((prices[i] ?? 0) < (prices[i - 1] ?? 0)) {
        this.logger.warn(
          `Price out of order: ${prices[i]} < ${prices[i - 1]} at index ${i}`
        );
        return false;
      }
    }

    return true;
  }

  // ─── PAGINATION ───────────────────────────────────────────────

  /**
   * Check if pagination is present (i.e., more than 1 page of results).
   */
  async isPaginationVisible(): Promise<boolean> {
    return await this.actionUtils.isVisible(this.pagination);
  }

  /**
   * Navigate to the next page of results.
   * JAVA EQUIVALENT: nextPageButton.click(); waitForPageLoad();
   */
  async goToNextPage(): Promise<void> {
    this.logger.info("Navigating to next page...");

    // Check next button exists and is enabled before clicking.
    const isEnabled = await this.actionUtils.isEnabled(this.nextPageButton);
    if (!isEnabled) {
      throw new Error("Next page button is disabled — already on last page!");
    }

    await this.actionUtils.click(this.nextPageButton, "Next Page Button");
    await this.waitForResultsToLoad();

    this.logger.info("✓ Navigated to next page.");
  }

  /**
   * Navigate to a specific page number.
   * Uses a dynamic locator to find the page number button.
   *
   * @param pageNumber - Page number to navigate to
   */
  async goToPage(pageNumber: number): Promise<void> {
    this.logger.info(`Navigating to page ${pageNumber}...`);

    // Dynamic locator — builds selector with runtime value.
    // JAVA EQUIVALENT: By.cssSelector(String.format(".pagination a[data-page='%d']", pageNumber))
    const pageBtn = this.locate(
      SearchPageLocators.pageNumberButton(pageNumber)
    );

    await this.actionUtils.click(pageBtn, `Page ${pageNumber} Button`);
    await this.waitForResultsToLoad();
  }

  // ─── RETRY-WRAPPED METHODS ────────────────────────────────────

  /**
   * Get result count with retry (for slow-loading pages).
   * Useful when results load asynchronously after search.
   */
  async getResultCountWithRetry(): Promise<number> {
    return await retryAction(
      async () => {
        const count = await this.getResultCount();
        if (count === 0) throw new Error("No results yet — retrying...");
        return count;
      },
      "get non-zero result count",
      5, // 5 attempts
      1000 // 1 second between attempts
    );
  }
}
