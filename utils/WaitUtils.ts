/**
 * FILE: utils/WaitUtils.ts
 * All wait strategies. JAVA EQUIVALENT: WaitUtils.java
 *
 * KEY DIFFERENCE FROM SELENIUM:
 *   Playwright auto-waits on every action. These explicit waits are
 *   for specific page-state conditions auto-wait cannot handle:
 *   spinners disappearing, counts, custom conditions, network calls.
 */

import { type Page, type Locator } from '@playwright/test';
import { Logger } from './Logger';

export class WaitUtils {
  private readonly page:    Page;
  private readonly logger:  Logger;
  private readonly DEFAULT_TIMEOUT = 10_000;

  constructor(page: Page) {
    this.page   = page;
    this.logger = new Logger('WaitUtils');
  }

  // ── Element state ────────────────────────────────────────────────────

  async waitForVisible(locator: Locator, timeout = this.DEFAULT_TIMEOUT): Promise<void> {
    this.logger.info('Waiting for element to be visible...');
    await locator.waitFor({ state: 'visible', timeout });
  }

  async waitForHidden(locator: Locator, timeout = this.DEFAULT_TIMEOUT): Promise<void> {
    this.logger.info('Waiting for element to be hidden...');
    await locator.waitFor({ state: 'hidden', timeout });
  }

  async waitForAttached(locator: Locator, timeout = this.DEFAULT_TIMEOUT): Promise<void> {
    await locator.waitFor({ state: 'attached', timeout });
  }

  async waitForDetached(locator: Locator, timeout = this.DEFAULT_TIMEOUT): Promise<void> {
    await locator.waitFor({ state: 'detached', timeout });
  }

  async waitForEnabled(locator: Locator, timeout = this.DEFAULT_TIMEOUT): Promise<void> {
    await locator.waitFor({ state: 'visible', timeout });
    await this.waitForCondition(async () => locator.isEnabled(), 'element to be enabled', timeout);
  }

  // ── Content waits ────────────────────────────────────────────────────

  async waitForText(locator: Locator, text: string, timeout = this.DEFAULT_TIMEOUT): Promise<void> {
    this.logger.info(`Waiting for text: "${text}"`);
    await locator.filter({ hasText: text }).waitFor({ timeout });
  }

  async waitForAttribute(locator: Locator, attr: string, value: string, timeout = this.DEFAULT_TIMEOUT): Promise<void> {
    await this.waitForCondition(
      async () => { const v = await locator.getAttribute(attr); return v !== null && v.includes(value); },
      `attribute "${attr}" contains "${value}"`, timeout
    );
  }

  // ── Page state ───────────────────────────────────────────────────────

  async waitForPageLoad(state: 'load' | 'domcontentloaded' | 'networkidle' = 'domcontentloaded'): Promise<void> {
    this.logger.info(`Waiting for page load state: ${state}`);
    await this.page.waitForLoadState(state);
  }

  async waitForURL(urlPattern: string | RegExp, timeout = this.DEFAULT_TIMEOUT): Promise<void> {
    this.logger.info(`Waiting for URL: ${urlPattern}`);
    await this.page.waitForURL(urlPattern, { timeout });
  }

  async waitForNetworkResponse(urlPattern: string | RegExp, timeout = this.DEFAULT_TIMEOUT): Promise<void> {
    this.logger.info(`Waiting for network response: ${urlPattern}`);
    await this.page.waitForResponse(urlPattern, { timeout });
  }

  // ── Count wait ───────────────────────────────────────────────────────

  async waitForCount(locator: Locator, count: number, timeout = this.DEFAULT_TIMEOUT): Promise<void> {
    this.logger.info(`Waiting for at least ${count} elements...`);
    await this.waitForCondition(async () => (await locator.count()) >= count, `count >= ${count}`, timeout);
  }

  // ── Spinner ──────────────────────────────────────────────────────────

  async waitForSpinnerToDisappear(spinner: Locator, timeout = 15_000): Promise<void> {
    this.logger.info('Waiting for spinner to disappear...');
    if (!(await spinner.isVisible())) return;
    await this.waitForHidden(spinner, timeout);
    this.logger.info('✓ Spinner gone.');
  }

  // ── Fixed delay (use sparingly) ──────────────────────────────────────

  async wait(ms: number): Promise<void> {
    this.logger.warn(`⚠️  Fixed wait: ${ms}ms. Replace with condition-based wait when possible.`);
    await this.page.waitForTimeout(ms);
  }

  // ── Custom condition ─────────────────────────────────────────────────

  async waitForCondition(
    conditionFn:  () => Promise<boolean>,
    description:  string = 'condition',
    timeout:      number  = this.DEFAULT_TIMEOUT,
    pollInterval: number  = 500
  ): Promise<void> {
    this.logger.info(`Waiting for: ${description}`);
    const start = Date.now();
    while (true) {
      if (await conditionFn()) { this.logger.info(`✓ Condition met: ${description}`); return; }
      if (Date.now() - start >= timeout) {
        throw new Error(`Timeout after ${timeout}ms waiting for "${description}"`);
      }
      await this.page.waitForTimeout(pollInterval);
    }
  }
}
