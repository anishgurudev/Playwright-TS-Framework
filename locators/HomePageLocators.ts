/**
 * FILE: locators/HomePageLocators.ts
 * All CSS selectors for the Home Page — no logic, strings only.
 * JAVA EQUIVALENT: HomePageLocators.java (public static final String constants)
 */

export const HomePageLocators = {
  // Header
  logo:              '.header-logo, [data-testid="logo"]',
  mainNav:           'nav.main-navigation',
  navLinks:          'nav.main-navigation a',

  // Search
  searchBox:         'input[type="search"], input[placeholder*="Search"]',
  searchButton:      'button[type="submit"], .search-submit',

  // Hero
  heroBanner:        '.hero-banner, .homepage-banner, [data-section="hero"]',
  heroCTAButton:     '.hero-banner a.btn, .banner-cta',

  // Products
  featuredProductsSection: '.featured-products, [data-section="featured"]',
  productCards:      '.product-card, .product-item',
  productCardTitle:  '.product-card .product-title, .product-item h2',
  productCardPrice:  '.product-card .price, .product-item .price',

  // Cart
  cartIcon:          '.cart-icon, a[href*="cart"], [data-testid="cart"]',
  cartItemCount:     '.cart-count, .cart-badge, [data-testid="cart-count"]',

  // Footer
  footer:                  'footer, .site-footer',
  footerLinks:             'footer a, .site-footer a',
  newsletterEmailInput:    'footer input[type="email"]',
  newsletterSubmitButton:  'footer button[type="submit"]',

  // Popups
  cookieBanner:        '.cookie-banner, #cookie-consent, [data-testid="cookie-banner"]',
  acceptCookiesButton: '.cookie-banner button, #accept-cookies, [data-testid="accept-cookies"]',
  emailPopup:          '.email-popup, .newsletter-popup, [data-testid="email-popup"]',
  closePopupButton:    '.popup-close, .modal-close, button[aria-label="Close"]',
} as const;
