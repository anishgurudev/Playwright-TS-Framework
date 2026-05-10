/**
 * ============================================================
 * FILE: pages/HomePage.ts
 * ============================================================
 * PURPOSE:
 *   Page Object for the Home Page of the e-commerce site.
 *   Encapsulates ALL interactions with the home page into
 *   clean, reusable methods.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → pages/HomePage.java
 *   Exact same concept! Page Object Model (POM) is POM
 *   regardless of the language.
 *
 * PAGE OBJECT MODEL (POM) EXPLAINED:
 *   PROBLEM WITHOUT POM:
 *     Test files contain raw locators and actions scattered everywhere.
 *     When the UI changes, you update locators in 10 different test files.
 *
 *   POM SOLUTION:
 *     Each page of the app has ONE class.
 *     The class has METHODS for each user action ("search", "clickLogo").
 *     Tests call these methods — they don't know HOW they work.
 *
 *   RESULT:
 *     When UI changes, update ONE page class. Tests don't need changes!
 *
 * STRUCTURE OF THIS FILE:
 *   1. Import locators (WHERE things are on the page)
 *   2. Define the class extending BasePage
 *   3. Initialize locators as properties
 *   4. Write methods for each user action
 *   5. Write getter methods that return data from the page
 *
 * KEY RULE:
 *   ✓ DO put: UI interactions, locator lookups, page-specific logic.
 *   ✗ DON'T put: test assertions (those go in test files).
 *   ✗ DON'T put: test data (that goes in test-data/ files).
 *
 * USAGE IN TESTS:
 *   // From fixture, you get a pre-initialized homePage object:
 *   test('search works', async ({ homePage }) => {
 *     await homePage.search('plates');
 *     await expect(page).toHaveURL(/search/);
 *   });
 * ============================================================
 */

import { type Page } from "@playwright/test";

// BasePage provides navigate(), waitForPageLoad(), assertPageTitle(), etc.
import { BasePage } from "../base/BasePage";

// Locators: WHERE things are on the home page.
import { HomePageLocators } from "../locators/HomePageLocators";

// Retry utility: for actions that might need a second attempt.
import { retryAction } from "../utils/RetryUtils";

// ─── TYPE DEFINITIONS ─────────────────────────────────────────────
// Define the shape of data returned by page methods.
// JAVA EQUIVALENT: A POJO / DTO class.

interface ProductCardInfo {
  title: string;
  price: string;
  index: number;
}

// ─── HomePage CLASS ────────────────────────────────────────────────
export class HomePage extends BasePage {
  // ── LOCATOR PROPERTIES ──────────────────────────────────────────
  // Pre-create Locator objects for all elements on this page.
  // Locators are LAZY in Playwright — they don't search the DOM yet.
  // The search happens when you interact with them (click, getText, etc.)
  //
  // JAVA EQUIVALENT:
  //   @FindBy(css = ".header-logo")
  //   private WebElement logo;
  //
  //   Or manually: driver.findElement(By.cssSelector(HomePageLocators.logo))
  //
  // WHY DEFINE THEM IN THE CONSTRUCTOR?
  //   Because `this.page` is only available after `super(page)` runs.
  //   TypeScript requires calling super() before accessing `this`.

  // Header elements
  private readonly logo;
  private readonly searchBox;
  private readonly searchButton;
  private readonly cartIcon;
  private readonly cartItemCount;

  // Content elements
  private readonly heroBanner;
  private readonly heroCTAButton;
  private readonly featuredProductsSection;
  private readonly productCards;

  // Popup/overlay elements
  private readonly cookieBanner;
  private readonly acceptCookiesButton;
  private readonly emailPopup;
  private readonly closePopupButton;

  // ── CONSTRUCTOR ──────────────────────────────────────────────────
  constructor(page: Page) {
    // MUST call super() first — initializes BasePage (page, waitUtils, logger, etc.)
    super(page);

    // Now we can use `this.locate()` (defined in BasePage).
    // Each call creates a Locator — a lazy handle to the element.
    this.logo = this.locate(HomePageLocators.logo);
    this.searchBox = this.locateByPlaceholder(HomePageLocators.searchBox);
    this.searchButton = this.locate(HomePageLocators.searchButton);
    this.cartIcon = this.locate(HomePageLocators.cartIcon);
    this.cartItemCount = this.locate(HomePageLocators.cartItemCount);

    this.heroBanner = this.locate(HomePageLocators.heroBanner);
    this.heroCTAButton = this.locate(HomePageLocators.heroCTAButton);
    this.featuredProductsSection = this.locate(
      HomePageLocators.featuredProductsSection
    );
    this.productCards = this.locate(HomePageLocators.productCards);

    this.cookieBanner = this.locate(HomePageLocators.cookieBanner);
    this.acceptCookiesButton = this.locate(
      HomePageLocators.acceptCookiesButton
    );
    this.emailPopup = this.locate(HomePageLocators.emailPopup);
    this.closePopupButton = this.locate(HomePageLocators.closePopupButton);
  }

  // ─── NAVIGATION METHODS ───────────────────────────────────────

  /**
   * Open the Home Page.
   * Calls BasePage.navigate() which uses baseURL from playwright.config.ts.
   *
   * JAVA EQUIVALENT: homePage.open() / driver.get(config.getURL())
   *
   * USAGE: await homePage.open();
   */
  async open(): Promise<void> {
    this.logger.info("Opening Home Page...");
    await this.navigate("/"); // Navigate to root path → baseURL + "/"
    await this.handlePopupsIfPresent(); // Dismiss any popups that appear on load
    this.logger.info("✓ Home Page opened.");
  }

  /**
   * Handle popups/overlays that might block interaction.
   * Cookie banners and email modals are common on e-commerce sites.
   *
   * JAVA EQUIVALENT: No direct equivalent — you'd write this as a helper
   * in BaseTest.java and call it after each navigation.
   *
   * This uses a TRY approach:
   *   - If the popup appears → close it.
   *   - If it doesn't appear → do nothing (no error).
   */
  async handlePopupsIfPresent(): Promise<void> {
    // Short timeout — we don't want to WAIT long if popup doesn't appear.
    const POPUP_TIMEOUT = 3000; // 3 seconds

    // Handle cookie consent banner
    try {
      await this.waitUtils.waitForVisible(this.cookieBanner, POPUP_TIMEOUT);
      this.logger.info("Cookie banner found, accepting...");
      await this.actionUtils.click(
        this.acceptCookiesButton,
        "Accept Cookies button"
      );
      await this.waitUtils.waitForHidden(this.cookieBanner, POPUP_TIMEOUT);
      this.logger.info("✓ Cookie banner dismissed.");
    } catch {
      // Popup didn't appear — that's fine, just continue.
      this.logger.debug("No cookie banner detected.");
    }

    // Handle email signup popup (often delayed by 2-3 seconds)
    try {
      await this.waitUtils.waitForVisible(this.emailPopup, POPUP_TIMEOUT);
      this.logger.info("Email popup found, closing...");
      await this.actionUtils.click(
        this.closePopupButton,
        "Close Email Popup button"
      );
      await this.waitUtils.waitForHidden(this.emailPopup, POPUP_TIMEOUT);
      this.logger.info("✓ Email popup dismissed.");
    } catch {
      this.logger.debug("No email popup detected.");
    }
  }

  // ─── SEARCH METHODS ───────────────────────────────────────────

  /**
   * Perform a search from the home page.
   *
   * JAVA EQUIVALENT:
   *   public void search(String keyword) {
   *     element.clear();
   *     element.sendKeys(keyword);
   *     searchButton.click();
   *   }
   *
   * @param keyword - Search term to enter
   *
   * USAGE: await homePage.search('ceramic plates');
   */
  async search(keyword: string): Promise<void> {
    this.logger.info(`Searching for: "${keyword}"`);

    // Wait for search box to be interactive, then fill it.
    await this.actionUtils.fill(this.searchBox, keyword, "Search box ");

    // Press Enter instead of clicking button — more reliable.
    // Some sites have autocomplete dropdowns that intercept button clicks.
    await this.actionUtils.pressKey(this.searchBox, "Enter");

    // Wait for navigation to the search results page.
    await this.waitUtils.waitForPageLoad("domcontentloaded");

    this.logger.info(`✓ Search submitted for: "${keyword}"`);
  }

  /**
   * Search with retry — if search box isn't immediately available.
   * Use this when the search box has a loading animation.
   */
  async searchWithRetry(keyword: string): Promise<void> {
    await retryAction(
      async () => await this.search(keyword),
      `search for "${keyword}"`,
      3, // Max 3 attempts
      1000 // 1 second between retries
    );
  }

  // ─── HEADER METHODS ───────────────────────────────────────────

  /**
   * Click the site logo (usually goes to home page).
   * JAVA EQUIVALENT: logo.click();
   */
  async clickLogo(): Promise<void> {
    this.logger.info("Clicking site logo...");
    await this.actionUtils.click(this.logo, "Site Logo");
    await this.waitUtils.waitForPageLoad();
  }

  /**
   * Click the cart icon to open the cart.
   * JAVA EQUIVALENT: cartIcon.click();
   */
  async openCart(): Promise<void> {
    this.logger.info("Opening cart...");
    await this.actionUtils.click(this.cartIcon, "Cart Icon");
  }

  /**
   * Get the number of items shown in the cart badge.
   *
   * JAVA EQUIVALENT:
   *   return Integer.parseInt(cartBadge.getText().trim());
   *
   * @returns Cart item count as number, or 0 if badge is not visible.
   */
  async getCartItemCount(): Promise<number> {
    this.logger.info("Getting cart item count...");

    // Check if the cart count badge is even visible.
    const isVisible = await this.actionUtils.isVisible(this.cartItemCount);
    if (!isVisible) {
      this.logger.info("Cart badge not visible — count is 0");
      return 0;
    }

    const countText = await this.actionUtils.getText(
      this.cartItemCount,
      "Cart Count Badge"
    );

    // Parse the text to a number.
    const count = parseInt(countText, 10);

    // parseInt returns NaN if it can't parse the string.
    // `isNaN()` checks for that case.
    if (isNaN(count)) {
      this.logger.warn(`Cart count text "${countText}" is not a number.`);
      return 0;
    }

    this.logger.info(`Cart item count: ${count}`);
    return count;
  }

  // ─── HERO SECTION METHODS ─────────────────────────────────────

  /**
   * Check if the hero banner is visible.
   * JAVA EQUIVALENT: heroBanner.isDisplayed()
   */
  async isHeroBannerVisible(): Promise<boolean> {
    return await this.actionUtils.isVisible(this.heroBanner);
  }

  /**
   * Click the hero banner's CTA button.
   * JAVA EQUIVALENT: heroCTAButton.click()
   */
  async clickHeroCTA(): Promise<void> {
    this.logger.info("Clicking Hero CTA button...");
    await this.actionUtils.scrollIntoView(this.heroCTAButton, "Hero CTA");
    await this.actionUtils.click(this.heroCTAButton, "Hero CTA Button");
    await this.waitUtils.waitForPageLoad();
  }

  // ─── PRODUCT SECTION METHODS ──────────────────────────────────

  /**
   * Check if featured products section is visible.
   */
  async isFeaturedProductsSectionVisible(): Promise<boolean> {
      return this.page.locator(HomePageLocators.featuredProductsSection).isVisible();

    // return await this.actionUtils.isVisible(this.featuredProductsSection);
  }

  /**
   * Get the count of product cards on the home page.
   *
   * JAVA EQUIVALENT:
   *   List<WebElement> cards = driver.findElements(By.cssSelector(".product-card"));
   *   return cards.size();
   */
  async getProductCardCount(): Promise<number> {
    const count = await this.actionUtils.count(this.productCards);
    this.logger.info(`Found ${count} product cards on home page`);
    return count;
  }

  /**
   * Get info from all visible product cards.
   *
   * Returns an array of objects: [{ title, price, index }, ...]
   *
   * JAVA EQUIVALENT:
   *   List<WebElement> cards = driver.findElements(productCardLocator);
   *   for (int i = 0; i < cards.size(); i++) {
   *     String title = cards.get(i).findElement(titleLocator).getText();
   *   }
   */
  async getAllProductCardInfo(): Promise<ProductCardInfo[]> {
    this.logger.info("Getting all product card information...");

    const count = await this.productCards.count();
    const products: ProductCardInfo[] = [];

    for (let i = 0; i < count; i++) {
      // Get the nth card using .nth(i) — 0-based index.
      // JAVA EQUIVALENT: cards.get(i)
      const card = this.productCards.nth(i);

      // Get title and price from WITHIN this specific card.
      // .locator() narrows the search to INSIDE the parent element.
      // JAVA EQUIVALENT: card.findElement(By.cssSelector(".product-title"))
      const titleLocator = card.locator(HomePageLocators.productCardTitle);
      const priceLocator = card.locator(HomePageLocators.productCardPrice);

      const title = (await titleLocator.textContent()) ?? "Unknown";
      const price = (await priceLocator.textContent()) ?? "Unknown";

      products.push({ title: title.trim(), price: price.trim(), index: i + 1 });
    }

    this.logger.info(`✓ Retrieved info for ${products.length} products.`);
    return products;
  }

  /**
   * Click on a product card by its index (1-based).
   *
   * JAVA EQUIVALENT: productCards.get(index - 1).click()
   *
   * @param index - 1-based index (1 = first product, 2 = second, etc.)
   */
  async clickProductByIndex(index: number): Promise<void> {
    this.logger.info(`Clicking product card at index: ${index}`);

    // .nth() is 0-based, but we use 1-based API for readability.
    // So index 1 (first) → .nth(0)
    const card = this.productCards.nth(index - 1);

    await this.actionUtils.scrollIntoView(card, `Product card #${index}`);
    await this.actionUtils.click(card, `Product Card #${index}`);
    await this.waitUtils.waitForPageLoad();
  }

  // ─── FOOTER METHODS ───────────────────────────────────────────

  /**
   * Scroll to the page footer.
   * JAVA EQUIVALENT: JavaScriptUtils.scrollToElement(driver, footer)
   */
  async scrollToFooter(): Promise<void> {
    const footer = this.locate(HomePageLocators.footer);
    await this.actionUtils.scrollIntoView(footer, "Page Footer");
  }

  /**
   * Subscribe to newsletter with email.
   * @param email - Email address to subscribe with
   */
  async subscribeToNewsletter(email: string): Promise<void> {
    this.logger.info(`Subscribing to newsletter with: ${email}`);

    await this.scrollToFooter();

    const emailInput = this.locate(HomePageLocators.newsletterEmailInput);
    const submitButton = this.locate(HomePageLocators.newsletterSubmitButton);

    await this.actionUtils.fill(emailInput, email, "Newsletter Email Input");
    await this.actionUtils.click(submitButton, "Newsletter Submit Button");

    this.logger.info("✓ Newsletter subscription submitted.");
  }

  // ─── ASSERTION-READY GETTERS ──────────────────────────────────
  // These return data that tests then use in assertions.
  // Keeps assertion logic OUT of page objects.

  /**
   * Get the page title text.
   * JAVA EQUIVALENT: driver.getTitle()
   */
  async getTitle(): Promise<string> {
    return await this.getPageTitle();
  }

  /**
   * Get the current URL.
   * JAVA EQUIVALENT: driver.getCurrentUrl()
   */
  async getURL(): Promise<string> {
    return await this.getCurrentURL();
  }
}
