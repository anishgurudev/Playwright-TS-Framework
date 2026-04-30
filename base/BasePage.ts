/**
 * ============================================================
 * FILE: base/BasePage.ts
 * ============================================================
 * PURPOSE:
 *   The foundation class that ALL page objects inherit from.
 *   Contains common functionality shared by every page:
 *   navigation, waiting, element interaction, and assertions.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → BaseTest.java
 *   In Java, BaseTest initializes WebDriver.
 *   Here, BasePage holds the `page` object (Playwright's equivalent
 *   of WebDriver) and provides reusable methods for all pages.
 *
 * INHERITANCE PATTERN (HOW IT WORKS):
 *   BasePage (this file)
 *      ↑ extends
 *   HomePage extends BasePage
 *      ↑ extends
 *   SearchListPage extends BasePage
 *
 *   Every page automatically gets navigate(), waitForLoad(),
 *   getTitle(), etc. without re-writing them.
 *
 * KEY CONCEPT — PAGE vs WEBDRIVER:
 *   In Selenium: you had WebDriver driver; driver.findElement(...)
 *   In Playwright: you have Page page; page.locator(...)
 *   The `Page` object IS the browser tab. It's more powerful
 *   than WebDriver — it handles waits automatically!
 * ============================================================
 */

// Playwright's core types. `Page` = one browser tab.
// `Locator` = a handle to a web element (like WebElement in Selenium).
// `expect` = Playwright's built-in assertion library.
import { type Page, type Locator, expect } from "@playwright/test";

// Our utility classes (explained in detail in their own files).
import { WaitUtils } from "../utils/WaitUtils";
import { ActionUtils } from "../utils/ActionUtils";
import { Logger } from "../utils/Logger";

// ─── BasePage CLASS ────────────────────────────────────────────────
export class BasePage {
  // ── PROTECTED PROPERTIES ──────────────────────────────────────
  // `protected` means: accessible in THIS class AND in child classes
  // (HomePage, SearchPage, etc.) but NOT from outside.
  //
  // JAVA EQUIVALENT:
  //   protected WebDriver driver; in BaseTest.java

  protected readonly page: Page; // The Playwright Page (browser tab)
  protected readonly waitUtils: WaitUtils; // Our custom wait helper
  protected readonly actionUtils: ActionUtils; // Our custom action helper
  protected readonly logger: Logger; // Our custom logger

  // ── CONSTRUCTOR ───────────────────────────────────────────────
  // Called when a child class does: new HomePage(page)
  // It receives the `page` (browser tab) from the test fixture
  // and stores it for use in all methods.
  //
  // JAVA EQUIVALENT:
  //   public BaseTest() { driver = DriverFactory.initDriver(); }
  constructor(page: Page) {
    this.page = page;

    // Initialize utilities, passing them the page instance.
    // All utils need `page` to interact with the browser.
    this.waitUtils = new WaitUtils(page);
    this.actionUtils = new ActionUtils(page);

    // Logger doesn't need `page` — it just writes to console/file.
    this.logger = new Logger(this.constructor.name);
    // this.constructor.name = the NAME of the child class at runtime.
    // So if HomePageextends BasePage, logger shows "HomePage" in logs.
  }

  // ─── NAVIGATION METHODS ───────────────────────────────────────

  /**
   * Navigate to a specific URL or path.
   *
   * JAVA EQUIVALENT: driver.get(url) or driver.navigate().to(url)
   *
   * @param url - Full URL or relative path (e.g., '/products')
   *              Playwright prepends baseURL from playwright.config.ts
   *              when you use relative paths.
   *
   * EXAMPLE:
   *   await this.navigate('/products');
   *   // Playwright navigates to: https://www.restaurantware.com/products
   */
  async navigate(url: string = "/"): Promise<void> {
    this.logger.info(`Navigating to: ${url}`);

    // page.goto() navigates and WAITS for the page to load.
    // 'domcontentloaded' = faster, waits for HTML to parse.
    // 'networkidle' = waits until no network requests for 500ms (slower but safer).
    // 'load' = waits for all resources (images, scripts) to load.
    await this.page.goto(url, { waitUntil: "domcontentloaded" });

    this.logger.info(`Navigation complete. Current URL: ${this.page.url()}`);
  }

  /**
   * Get the current page URL.
   * JAVA EQUIVALENT: driver.getCurrentUrl()
   */
  async getCurrentURL(): Promise<string> {
    return this.page.url();
  }

  /**
   * Get the current page title.
   * JAVA EQUIVALENT: driver.getTitle()
   */
  async getPageTitle(): Promise<string> {
    const title = await this.page.title();
    this.logger.info(`Page title: "${title}"`);
    return title;
  }

  /**
   * Refresh the current page.
   * JAVA EQUIVALENT: driver.navigate().refresh()
   */
  async refreshPage(): Promise<void> {
    this.logger.info("Refreshing page...");
    await this.page.reload({ waitUntil: "domcontentloaded" });
  }

  /**
   * Navigate back in browser history.
   * JAVA EQUIVALENT: driver.navigate().back()
   */
  async goBack(): Promise<void> {
    this.logger.info("Navigating back...");
    await this.page.goBack({ waitUntil: "domcontentloaded" });
  }

  // ─── WAIT METHODS ─────────────────────────────────────────────

  /**
   * Wait for the page to fully load.
   * Playwright auto-waits, but sometimes you need explicit control.
   *
   * JAVA EQUIVALENT: WaitUtils.waitForPageLoad(driver)
   */
  async waitForPageLoad(): Promise<void> {
    // 'load' event fires when ALL resources (images, JS, CSS) are loaded.
    await this.page.waitForLoadState("load");
  }

  /**
   * Wait for a network request to complete.
   * Useful when a button click triggers an API call.
   *
   * JAVA EQUIVALENT: No direct equivalent — this is Playwright-exclusive!
   *
   * @param urlPattern - URL substring or regex to match the API call
   *
   * EXAMPLE:
   *   await this.waitForAPIResponse('/api/products');
   */
  async waitForAPIResponse(urlPattern: string | RegExp): Promise<void> {
    this.logger.info(`Waiting for API response matching: ${urlPattern}`);
    await this.page.waitForResponse(urlPattern);
  }

  // ─── ELEMENT HELPER METHODS ───────────────────────────────────
  // These are "protected" — only child page classes can use them.
  // Direct tests shouldn't call these; they should call page methods instead.

  /**
   * Get a Locator by CSS selector.
   *
   * JAVA EQUIVALENT: driver.findElement(By.cssSelector(selector))
   *
   * KEY DIFFERENCE FROM SELENIUM:
   *   In Selenium, findElement() IMMEDIATELY searches the DOM.
   *   If the element isn't there yet, it throws an exception.
   *   In Playwright, locator() is LAZY — it doesn't search until
   *   you actually interact with it (click, getText, etc.).
   *   This is WHY Playwright has fewer stale element issues!
   *
   * @param selector - CSS selector string
   */
  protected locate(selector: string): Locator {
    return this.page.locator(selector);
  }

  /**
   * Get a Locator by text content.
   *
   * JAVA EQUIVALENT: driver.findElement(By.xpath("//*[text()='text']"))
   *
   * @param text - Exact or partial text to search for
   * @param exact - true = exact match, false = partial match (default)
   */
  protected locateByText(text: string, exact: boolean = false): Locator {
    return this.page.getByText(text, { exact });
  }

   /**
   * Get a Locator by text content.
   *
   * JAVA EQUIVALENT: driver.findElement(By.xpath("//*[text()='text']"))
   * Playwright - getByPlaceholder(text,{exact})
   * @param text - Exact or partial text to search for
   * @param exact - true = exact match, false = partial match (default)
   */
  protected locateByPlaceholder(text:string, exact: boolean= false):Locator{
    return this.page.getByPlaceholder(text,{exact});
  }
  /**
   * Get a Locator by ARIA role (accessibility).
   * This is the RECOMMENDED way in Playwright — it's resilient to UI changes!
   *
   * @param role - ARIA role (e.g., 'button', 'link', 'heading', 'textbox')
   * @param name - Accessible name (text on the button, label on input)
   *
   * EXAMPLE:
   *   this.locateByRole('button', 'Add to Cart')
   *   // Finds: <button>Add to Cart</button>
   */
  protected locateByRole(
    role: Parameters<Page["getByRole"]>[0],
    name?: string
  ): Locator {
    return this.page.getByRole(role, name ? { name } : undefined);
  }

  /**
   * Get a Locator by test ID attribute.
   * Requires adding data-testid="..." attributes to your HTML elements.
   * This is the MOST STABLE locator strategy!
   *
   * JAVA EQUIVALENT: By.cssSelector('[data-testid="..."]')
   *
   * @param testId - The value of data-testid attribute
   *
   * HTML EXAMPLE: <button data-testid="add-to-cart">Add to Cart</button>
   * USAGE: this.locateByTestId('add-to-cart')
   */
  protected locateByTestId(testId: string): Locator {
    return this.page.getByTestId(testId);
  }

  // ─── ASSERTION HELPERS ────────────────────────────────────────
  // Pre-built assertions you can call from page classes.
  // JAVA EQUIVALENT: TestNG assertions (assertEquals, assertTrue)

  /**
   * Assert the page title contains expected text.
   * @param expectedTitle - Expected text in the title
   */
  async assertPageTitle(expectedTitle: string): Promise<void> {
    this.logger.info(`Asserting page title contains: "${expectedTitle}"`);

    // `expect` is Playwright's assertion library.
    // It auto-retries until the assertion passes or timeout is reached.
    // JAVA EQUIVALENT: Assert.assertEquals(driver.getTitle(), expectedTitle)
    await expect(this.page).toHaveTitle(new RegExp(expectedTitle, "i"));
    // The RegExp with 'i' flag makes it case-insensitive.
  }

  /**
   * Assert the current URL contains expected text.
   * @param expectedURLPart - String that should appear in the URL
   */
  async assertURLContains(expectedURLPart: string): Promise<void> {
    this.logger.info(`Asserting URL contains: "${expectedURLPart}"`);
    await expect(this.page).toHaveURL(new RegExp(expectedURLPart));
  }

  /**
   * Assert that a locator is visible on the page.
   * JAVA EQUIVALENT: assertTrue(driver.findElement(...).isDisplayed())
   */
  async assertVisible(locator: Locator, description?: string): Promise<void> {
    this.logger.info(
      `Asserting element is visible: ${description || "element"}`
    );
    await expect(locator).toBeVisible();
  }

  /**
   * Assert element has specific text content.
   * JAVA EQUIVALENT: assertEquals(element.getText(), expectedText)
   */
  async assertText(locator: Locator, expectedText: string): Promise<void> {
    this.logger.info(`Asserting text equals: "${expectedText}"`);
    await expect(locator).toHaveText(expectedText);
  }

  /**
   * Take a screenshot. Named screenshots are easier to find later.
   * JAVA EQUIVALENT: ScreenshotUtil.captureScreenshot(driver, name)
   *
   * @param name - File name for the screenshot (without extension)
   */
  async takeScreenshot(name: string): Promise<void> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fileName = `screenshots/${name}-${timestamp}.png`;
    this.logger.info(`Taking screenshot: ${fileName}`);

    await this.page.screenshot({
      path: fileName,
      fullPage: true, // Capture entire scrollable page, not just viewport
    });
  }
}
