/**
 * ============================================================
 * FILE: base/BasePage.ts  (v2 — Self-Healing Edition)
 * ============================================================
 * WHAT CHANGED FROM v1:
 *   actionUtils property type changed from ActionUtils
 *   to HealingInterceptor.
 *
 *   That is the ONLY change visible to page objects.
 *   All method signatures are identical (same public API).
 *   Every page object (HomePage, SearchPage, ProductPage) works
 *   without a single line change — they still call:
 *     await this.actionUtils.click(locator, 'description')
 *   But now that call is intercepted by HealingInterceptor,
 *   which triggers the healing chain on failure.
 *
 * HOW HEALING FLOWS THROUGH:
 *   HomePage.search()
 *     → this.actionUtils.fill(searchBox, keyword)
 *       → HealingInterceptor.fill()           ← healing wrapper
 *         → ActionUtils.fill()                ← real action
 *           ← fails (element not found)
 *         → HealingEngine.heal()              ← 3-layer healing
 *         → ActionUtils.fill(healedLocator)   ← retry with healed selector
 *       ← returns (test continues unaware)
 *     ← search() continues normally
 *
 * JAVA EQUIVALENT:
 *   Replacing SeleniumAction.java with a subclass that overrides
 *   click/sendKeys/etc. to add healing — all page objects remain untouched.
 * ============================================================
 */

import { type Page, type Locator, expect } from '@playwright/test';
import { WaitUtils }          from '../utils/WaitUtils';
import { HealingInterceptor } from '../self-healing/HealingInterceptor';
import { Logger }             from '../utils/Logger';

export class BasePage {

  // ── PROTECTED PROPERTIES ──────────────────────────────────────────────
  protected readonly page:          Page;
  protected readonly waitUtils:     WaitUtils;
  protected readonly logger:        Logger;

  // KEY CHANGE: actionUtils is now HealingInterceptor, not plain ActionUtils.
  // Same public API — page objects call it identically to before.
  // The healing magic happens inside HealingInterceptor transparently.
  protected readonly actionUtils:   HealingInterceptor;

  constructor(page: Page) {
    this.page        = page;
    this.waitUtils   = new WaitUtils(page);
    this.logger      = new Logger(this.constructor.name);

    // HealingInterceptor wraps ActionUtils internally.
    // Page objects never know the difference.
    this.actionUtils = new HealingInterceptor(page);
  }

  // ─── NAVIGATION ───────────────────────────────────────────────────────

  async navigate(url: string = '/'): Promise<void> {
    this.logger.info(`Navigating to: ${url}`);
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
    this.logger.info(`Navigation complete. URL: ${this.page.url()}`);
  }

  async getCurrentURL(): Promise<string> {
    return this.page.url();
  }

  async getPageTitle(): Promise<string> {
    const title = await this.page.title();
    this.logger.info(`Page title: "${title}"`);
    return title;
  }

  async refreshPage(): Promise<void> {
    this.logger.info('Refreshing page...');
    await this.page.reload({ waitUntil: 'domcontentloaded' });
  }

  async goBack(): Promise<void> {
    this.logger.info('Navigating back...');
    await this.page.goBack({ waitUntil: 'domcontentloaded' });
  }

  // ─── WAIT METHODS ─────────────────────────────────────────────────────

  async waitForPageLoad(): Promise<void> {
    await this.page.waitForLoadState('load');
  }

  async waitForAPIResponse(urlPattern: string | RegExp): Promise<void> {
    this.logger.info(`Waiting for API response: ${urlPattern}`);
    await this.page.waitForResponse(urlPattern);
  }

  // ─── LOCATOR FACTORIES ────────────────────────────────────────────────

  protected locate(selector: string): Locator {
    return this.page.locator(selector);
  }

  protected locateByText(text: string, exact: boolean = false): Locator {
    return this.page.getByText(text, { exact });
  }

  protected locateByRole(
    role: Parameters<Page['getByRole']>[0],
    name?: string
  ): Locator {
    return this.page.getByRole(role, name ? { name } : undefined);
  }

  protected locateByTestId(testId: string): Locator {
    return this.page.getByTestId(testId);
  }

  // ─── ASSERTION HELPERS ────────────────────────────────────────────────

  async assertPageTitle(expectedTitle: string): Promise<void> {
    this.logger.info(`Asserting page title contains: "${expectedTitle}"`);
    await expect(this.page).toHaveTitle(new RegExp(expectedTitle, 'i'));
  }

  async assertURLContains(expectedURLPart: string): Promise<void> {
    this.logger.info(`Asserting URL contains: "${expectedURLPart}"`);
    await expect(this.page).toHaveURL(new RegExp(expectedURLPart));
  }

  async assertVisible(locator: Locator, description?: string): Promise<void> {
    this.logger.info(`Asserting visible: ${description ?? 'element'}`);
    await expect(locator).toBeVisible();
  }

  async assertText(locator: Locator, expectedText: string): Promise<void> {
    this.logger.info(`Asserting text: "${expectedText}"`);
    await expect(locator).toHaveText(expectedText);
  }

  async takeScreenshot(name: string): Promise<void> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName  = `screenshots/${name}-${timestamp}.png`;
    this.logger.info(`Taking screenshot: ${fileName}`);
    await this.page.screenshot({ path: fileName, fullPage: true });
  }

  // ─── HEALING REPORT ───────────────────────────────────────────────────

  /**
   * Get the healing log for this page's test session.
   * Called by fixtures/testFixture.ts in afterEach to attach to report.
   */
  getHealingLog() {
    return this.actionUtils.getHealingLog();
  }

  wasHealingTriggered(): boolean {
    return this.actionUtils.wasHealingTriggered();
  }
}
