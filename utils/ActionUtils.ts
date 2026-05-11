/**
 * FILE: utils/ActionUtils.ts
 * Wraps every Playwright action with logging and error context.
 * JAVA EQUIVALENT: SeleniumAction.java + JavaScriptUtils.java
 *
 * NOTE: In the self-healing framework, BasePage uses HealingInterceptor
 * which wraps THIS class. ActionUtils remains the "real" action layer.
 */

import { type Page, type Locator } from '@playwright/test';
import { Logger }    from './Logger';
import { WaitUtils } from './WaitUtils';

export class ActionUtils {
  private readonly page:      Page;
  private readonly logger:    Logger;
  private readonly waitUtils: WaitUtils;

  constructor(page: Page) {
    this.page      = page;
    this.logger    = new Logger('ActionUtils');
    this.waitUtils = new WaitUtils(page);
  }

  // ── Click ────────────────────────────────────────────────────────────

  async click(locator: Locator, description = 'element'): Promise<void> {
    this.logger.info(`Clicking: ${description}`);
    try {
      await this.waitUtils.waitForVisible(locator);
      await locator.click();
      this.logger.info(`✓ Clicked: ${description}`);
    } catch {
      this.logger.warn(`Normal click failed on "${description}", trying JS click...`);
      await this.jsClick(locator, description);
    }
  }

  async jsClick(locator: Locator, description = 'element'): Promise<void> {
    this.logger.info(`JS Clicking: ${description}`);
    await locator.evaluate((el: HTMLElement) => el.click());
    this.logger.info(`✓ JS Clicked: ${description}`);
  }

  async doubleClick(locator: Locator, description = 'element'): Promise<void> {
    this.logger.info(`Double-clicking: ${description}`);
    await this.waitUtils.waitForVisible(locator);
    await locator.dblclick();
  }

  async rightClick(locator: Locator, description = 'element'): Promise<void> {
    this.logger.info(`Right-clicking: ${description}`);
    await locator.click({ button: 'right' });
  }

  // ── Text input ───────────────────────────────────────────────────────

  async fill(locator: Locator, text: string, description = 'input field'): Promise<void> {
    this.logger.info(`Filling "${description}" with: "${text}"`);
    await this.waitUtils.waitForVisible(locator);
    await locator.fill(text);
    this.logger.info(`✓ Filled: ${description}`);
  }

  async typeSlowly(locator: Locator, text: string, description = 'input field', delayMs = 50): Promise<void> {
    this.logger.info(`Slowly typing into "${description}": "${text}"`);
    await this.waitUtils.waitForVisible(locator);
    await locator.focus();
    await locator.pressSequentially(text, { delay: delayMs });
    this.logger.info(`✓ Typed into: ${description}`);
  }

  async clear(locator: Locator, description = 'input field'): Promise<void> {
    this.logger.info(`Clearing: ${description}`);
    await locator.clear();
  }

  async pressKey(locator: Locator, key: string): Promise<void> {
    this.logger.info(`Pressing key: ${key}`);
    await locator.press(key);
  }

  // ── Select ───────────────────────────────────────────────────────────

  async selectByText(locator: Locator, text: string, description = 'dropdown'): Promise<void> {
    this.logger.info(`Selecting "${text}" from ${description}`);
    await locator.selectOption({ label: text });
  }

  async selectByValue(locator: Locator, value: string, description = 'dropdown'): Promise<void> {
    this.logger.info(`Selecting value "${value}" from ${description}`);
    await locator.selectOption({ value });
  }

  // ── Mouse ────────────────────────────────────────────────────────────

  async hover(locator: Locator, description = 'element'): Promise<void> {
    this.logger.info(`Hovering: ${description}`);
    await this.waitUtils.waitForVisible(locator);
    await locator.hover();
  }

  async scrollIntoView(locator: Locator, description = 'element'): Promise<void> {
    this.logger.info(`Scrolling into view: ${description}`);
    await locator.scrollIntoViewIfNeeded();
  }

  async scrollPage(x: number, y: number): Promise<void> {
    this.logger.info(`Scrolling page by x:${x}, y:${y}`);
    await this.page.mouse.wheel(x, y);
  }

  // ── Getters ──────────────────────────────────────────────────────────

  async getText(locator: Locator, description = 'element'): Promise<string> {
    await this.waitUtils.waitForVisible(locator);
    const text = await locator.innerText();
    this.logger.info(`Text of ${description}: "${text.trim()}"`);
    return text.trim();
  }

  async getInputValue(locator: Locator, description = 'input'): Promise<string> {
    const value = await locator.inputValue();
    this.logger.info(`Input value of ${description}: "${value}"`);
    return value;
  }

  async getAttribute(locator: Locator, attribute: string): Promise<string | null> {
    return locator.getAttribute(attribute);
  }

  // ── State checks ─────────────────────────────────────────────────────

  async isVisible(locator: Locator): Promise<boolean>  { return locator.isVisible(); }
  async isEnabled(locator: Locator): Promise<boolean>  { return locator.isEnabled(); }
  async isChecked(locator: Locator): Promise<boolean>  { return locator.isChecked(); }

  async count(locator: Locator): Promise<number> {
    const count = await locator.count();
    this.logger.info(`Element count: ${count}`);
    return count;
  }

  // ── File upload ──────────────────────────────────────────────────────

  async uploadFile(locator: Locator, filePath: string): Promise<void> {
    this.logger.info(`Uploading file: ${filePath}`);
    await locator.setInputFiles(filePath);
  }
}
