/**
 * ============================================================
 * FILE: locators/HomePageLocators.ts
 * ============================================================
 * PURPOSE:
 *   Stores ALL web element locators for the Home Page.
 *   Locators are SEPARATED from page logic (actions).
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → locators/ package (your existing locator classes)
 *   You already had this pattern — great practice!
 *
 * WHY SEPARATE LOCATORS FROM PAGE LOGIC?
 *   1. MAINTAINABILITY: When the UI changes (e.g., a CSS class
 *      is renamed), you only update ONE file — this one.
 *      You don't dig through page code to find locators.
 *
 *   2. REUSABILITY: Multiple page classes can import the
 *      same locators if needed.
 *
 *   3. READABILITY: Your page class reads like English:
 *      "click searchBox", not "click #search-input-field-v2"
 *
 * LOCATOR TYPES (best to worst stability):
 *   1. data-testid  → Most stable. Won't break if CSS/text changes.
 *   2. ARIA roles   → Semantic, stable, also tests accessibility.
 *   3. CSS selector → Common, usually stable.
 *   4. XPath        → Fragile, brittle, avoid when possible.
 *   5. Text match   → Breaks if copy is edited.
 *
 * HOW TO DEFINE LOCATORS:
 *   Use plain strings (CSS selectors, XPath).
 *   The actual Locator object is created in the Page class
 *   using this.locate(HomePageLocators.searchBox).
 *
 * PLAYWRIGHT TIP:
 *   Open your app, right-click an element → Inspect → Copy selector
 *   OR use Playwright's codegen: `npx playwright codegen <url>`
 *   It records your clicks and generates locators automatically!
 * ============================================================
 */

// We export a plain object (not a class) — just a lookup table.
// JAVA EQUIVALENT: A class with public static final String constants.
//
// JAVA:
//   public class HomePageLocators {
//     public static final String SEARCH_BOX = "#search-input";
//   }
//
// TYPESCRIPT:
//   export const HomePageLocators = { searchBox: '#search-input' }

export const HomePageLocators = {
  // ─── NAVIGATION / HEADER ────────────────────────────────────────

  // The main logo image/link in the top-left corner.
  // Best practice: use descriptive names that explain WHAT the element IS,
  // not WHERE it is on the page.
  logo: ".header-logo",

  // Top navigation menu items
  mainNav: "nav.main-navigation",
  navLinks: "nav.main-navigation a",

  // ─── SEARCH ─────────────────────────────────────────────────────

  // The search input box in the header.
  // Using a specific ID is very reliable — IDs rarely change.
  searchBox: 'Search',

  // The search submit button (magnifying glass icon).
  searchButton: 'button[type="submit"], .search-submit',

  // ─── HERO / BANNER ──────────────────────────────────────────────

  // The large banner at the top of the home page.
  heroBanner: ".hero-banner, .homepage-banner, [data-section='hero']",

  // Call-to-action button in the hero banner.
  heroCTAButton: ".hero-banner a.btn, .banner-cta",

  // ─── FEATURED PRODUCTS / CATEGORIES ─────────────────────────────

  // Container wrapping all featured product cards.
// Add or update the locator for the featured products section
featuredProductsSection: "main .featured-products, main [data-section='featured']",

  // Individual product cards inside featured section.
  // IMPORTANT: This matches MULTIPLE elements — like findElements() in Selenium.
  widgetCards: "div.card-information.product_details",
  productCards: "div.card-information.product_details",

  // Product name/title inside each card.
  productCardTitle: ".product-card .product-title, .product-item h2",

  // Product price inside each card.
  productCardPrice: ".product-card .price, .product-item .price",

  // ─── CART ────────────────────────────────────────────────────────

  // Cart icon/link in the header.
  cartIcon: ".cart-icon, a[href*='cart'], [data-testid='cart']",

  // Cart item count badge (the little number on the cart icon).
  cartItemCount: ".cart-count, .cart-badge, [data-testid='cart-count']",

  // ─── FOOTER ──────────────────────────────────────────────────────

  footer: "footer, .site-footer",
  footerLinks: "footer a, .site-footer a",
  newsletterEmailInput: 'footer input[type="email"]',
  newsletterSubmitButton: 'footer button[type="submit"]',

  // ─── POPUP / MODAL ───────────────────────────────────────────────

  // Cookie consent banner (common on e-commerce sites).
  cookieBanner: ".cookie-banner, #cookie-consent, [data-testid='cookie-banner']",
  acceptCookiesButton:
    ".cookie-banner button, #accept-cookies, [data-testid='accept-cookies']",

  // Email signup popup (often appears after a few seconds).
  emailPopup: ".email-popup, .newsletter-popup, [data-testid='email-popup']",
  closePopupButton:
    ".popup-close, .modal-close, button[aria-label='Close'], [data-testid='close-popup']",
} as const;
// `as const` makes all values READONLY — prevents accidental modification.
// JAVA EQUIVALENT: final keyword on each constant.

// ─── NAMED EXPORT FOR BETTER IMPORTS ──────────────────────────────
// You can now do:
//   import { HomePageLocators } from '../locators/HomePageLocators';
//
// And use like:
//   this.locate(HomePageLocators.searchBox)
