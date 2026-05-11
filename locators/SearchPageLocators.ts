/**
 * FILE: locators/SearchPageLocators.ts
 * All selectors for the Search Results / Product List page.
 * Includes dynamic locator functions for runtime values.
 */

export const SearchPageLocators = {
  // Search bar
  searchInput:       'input[type="search"], .search-field',
  searchSubmit:      'button[type="submit"]',

  // Results info
  resultsCountText:  '.results-count, .search-results-count, [data-testid="results-count"]',
  noResultsMessage:  '.no-results, .search-no-results, [data-testid="no-results"]',

  // Product grid
  productGrid:       '.product-grid, .search-results, .products-list',
  productItems:      '.product-item, .product-card, [data-testid="product-card"]',
  productTitle:      '.product-title, .product-name, h2.title',
  productPrice:      '.price, .product-price',
  productImage:      '.product-image img',
  addToCartButton:   'button.add-to-cart, [data-testid="add-to-cart"], button[aria-label*="Add to cart"]',

  // Filter / sort
  filterSection:     '.filters, .facets, [data-testid="filters"]',
  sortDropdown:      'select[name="sort"], .sort-select, [data-testid="sort-dropdown"]',
  filterCheckboxes:  'input[type="checkbox"].filter-option',

  // Pagination
  pagination:        '.pagination, [data-testid="pagination"]',
  nextPageButton:    '.pagination .next, a[aria-label="Next page"], [data-testid="next-page"]',
  prevPageButton:    '.pagination .prev, a[aria-label="Previous page"]',

  // Dynamic locator functions
  productByName:  (name: string):   string => `.product-item:has(.product-title:text("${name}"))`,
  productByIndex: (index: number):  string => `.product-item:nth-child(${index})`,
  sortOption:     (value: string):  string => `select[name="sort"] option[value="${value}"]`,
  pageNumberButton:(page: number):  string => `.pagination a[data-page="${page}"]`,
} as const;
