/**
 * ============================================================
 * FILE: locators/SearchPageLocators.ts
 * ============================================================
 * PURPOSE:
 *   All locators for the Search Results / Product List Page.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → Equivalent to your SearchListPage locators file.
 *
 * NOTE ON DYNAMIC LOCATORS:
 *   Some locators need to be DYNAMIC — they change based on
 *   runtime values (e.g., product name, page number).
 *
 *   For dynamic locators, we use FUNCTIONS instead of strings.
 *   The function takes a parameter and returns the selector string.
 *
 *   EXAMPLE:
 *     // Static:  '.product-item'           (always the same)
 *     // Dynamic: '.product-item:nth-child(2)' (changes per index)
 *
 *   JAVA EQUIVALENT:
 *     String.format(".product-item:nth-child(%d)", index)
 *     or XPath: //*[text()='%s']
 * ============================================================
 */

export const SearchPageLocators = {
  // ─── SEARCH BAR (also present on search results page) ─────────────
  searchInput: 'input[type="search"], .search-field',
  searchSubmit: 'button[type="submit"]',

  // ─── RESULTS INFO ────────────────────────────────────────────────
  // "Showing X results for Y" text
  resultsCountText: ".results-count, .search-results-count, [data-testid='results-count']",

  // "No results found" message when search returns nothing
  noResultsMessage:
    ".no-results, .search-no-results, [data-testid='no-results']",

  // ─── PRODUCT GRID ────────────────────────────────────────────────
  // Container for all product cards in the results
  productGrid: ".product-grid, .search-results, .products-list",

  // Each individual product card in results
  productItems: ".product-item, .product-card, [data-testid='product-card']",

  // Inside each product card:
  productTitle: ".product-title, .product-name, h2.title",
  productPrice: ".price, .product-price",
  productImage: ".product-image img",
  addToCartButton:
    'button.add-to-cart, [data-testid="add-to-cart"], button[aria-label*="Add to cart"]',

  // ─── FILTERS / SORTING (left sidebar or top bar) ──────────────────
  filterSection: ".filters, .facets, [data-testid='filters']",
  sortDropdown:
    'select[name="sort"], .sort-select, [data-testid="sort-dropdown"]',

  // Filter checkboxes (by category, price range, etc.)
  filterCheckboxes: 'input[type="checkbox"].filter-option',

  // ─── PAGINATION ──────────────────────────────────────────────────
  pagination: ".pagination, [data-testid='pagination']",
  nextPageButton:
    ".pagination .next, a[aria-label='Next page'], [data-testid='next-page']",
  prevPageButton:
    ".pagination .prev, a[aria-label='Previous page'], [data-testid='prev-page']",

  // ─── DYNAMIC LOCATOR FUNCTIONS ────────────────────────────────────
  // These are FUNCTIONS that return locator strings.
  // Use when the selector needs a runtime value.
  //
  // USAGE: this.locate(SearchPageLocators.productByName('Plate'))
  // JAVA EQUIVALENT: String.format(locator, variable)

  /**
   * Locates a product card by its exact title text.
   * @param name - Product name to find
   * USAGE: SearchPageLocators.productByName('White Dinner Plate')
   */
  productByName: (name: string): string =>
    `.product-item:has(.product-title:text("${name}"))`,
  // :has() is a CSS pseudo-class — finds parent containing a child.
  // :text() is Playwright's custom CSS extension — matches text content.

  /**
   * Locates a product card by its position in the grid (1-based).
   * @param index - 1-based index (1 = first product)
   * USAGE: SearchPageLocators.productByIndex(1) → first product
   */
  productByIndex: (index: number): string =>
    `.product-item:nth-child(${index})`,

  /**
   * Locates a sort option by its value.
   * @param value - The option value attribute (e.g., 'price-asc')
   */
  sortOption: (value: string): string =>
    `select[name="sort"] option[value="${value}"]`,

  /**
   * Locates a specific page number in pagination.
   * @param pageNumber - The page number to click
   */
  pageNumberButton: (pageNumber: number): string =>
    `.pagination a[data-page="${pageNumber}"]`,
} as const;
