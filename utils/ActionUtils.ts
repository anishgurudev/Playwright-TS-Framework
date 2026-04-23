/**
 * ============================================================
 * FILE: utils/ActionUtils.ts
 * ============================================================
 * PURPOSE:
 *   Wraps Playwright's raw actions (click, type, hover, etc.)
 *   with error handling, logging, and retry logic.
 *   This is the single source of truth for ALL UI interactions.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → SeleniumAction.java + JavaScriptUtils.java
 *   Just like SeleniumAction abstracted WebDriver calls,
 *   ActionUtils abstracts Playwright calls.
 *
 * WHY WRAP PLAYWRIGHT ACTIONS?
 *   1. LOGGING: Every action is logged automatically.
 *   2. RETRY: If an action fails due to timing, we retry.
 *   3. SINGLE POINT OF CHANGE: To add logging to ALL clicks,
 *      you change ONE method here — not 50 places.
 *   4. READABILITY: page.click(selector) becomes
 *      await this.actionUtils.click(locator, 'Submit button')
 *
 * BEGINNER NOTE — ASYNC/AWAIT:
 *   In Java: WebDriver actions are SYNCHRONOUS (blocking).
 *            driver.click() waits until click is done.
 *
 *   In TypeScript/Playwright: actions are ASYNCHRONOUS.
 *   They return a Promise (a "future result").
 *   `await` means: "wait here until this Promise resolves."
 *   Without `await`, you'd continue before the click finishes!
 *
 *   Rule of thumb: Always `await` any method that returns Promise<...>.
 * ============================================================
 */

import { type Page, type Locator } from "@playwright/test";
import { Logger } from "./Logger";
import { WaitUtils } from "./WaitUtils";

export class ActionUtils {
  // Private properties — only this class can access them.
  private readonly page: Page;
  private readonly logger: Logger;
  private readonly waitUtils: WaitUtils;

  constructor(page: Page) {
    this.page = page;
    this.logger = new Logger("ActionUtils");
    this.waitUtils = new WaitUtils(page);
  }

  // ─── CLICK ACTIONS ────────────────────────────────────────────

  /**
   * Click on an element. Waits for it to be visible and enabled first.
   *
   * JAVA EQUIVALENT: SeleniumAction.click(element) or element.click()
   *
   * @param locator - The element to click
   * @param description - Human-readable name for logging (e.g., 'Submit button')
   *
   * PLAYWRIGHT AUTO-WAITS:
   *   Playwright's click() automatically waits for the element to be:
   *   ✓ Visible (not hidden)
   *   ✓ Stable (not animating)
   *   ✓ Enabled (not disabled)
   *   ✓ Receiving events (not covered by overlay)
   *   This eliminates most "element not clickable" errors from Selenium!
   */
  async click(locator: Locator, description: string = "element"): Promise<void> {
    this.logger.info(`Clicking: ${description}`);

    try {
      // Wait for element to be visible BEFORE clicking.
      await this.waitUtils.waitForVisible(locator);
      await locator.click();
      this.logger.info(`✓ Clicked: ${description}`);
    } catch (error) {
      // If normal click fails, try JavaScript click as fallback.
      // This handles cases where overlays block the element.
      this.logger.warn(
        `Normal click failed on "${description}", trying JS click...`
      );
      await this.jsClick(locator, description);
    }
  }

  /**
   * Click using JavaScript (bypasses CSS/overlay blocking).
   *
   * JAVA EQUIVALENT: JavaScriptUtils.jsClick(driver, element)
   * Use this ONLY when normal click fails — it skips Playwright's
   * auto-wait checks, so it can click hidden or disabled elements too.
   *
   * @param locator - The element to click
   * @param description - Human-readable name for logging
   */
  async jsClick(
    locator: Locator,
    description: string = "element"
  ): Promise<void> {
    this.logger.info(`JS Clicking: ${description}`);

    // evaluate() runs JavaScript IN the browser.
    // The `el => el.click()` is the JS code that runs in the browser context.
    // JAVA EQUIVALENT: ((JavascriptExecutor) driver).executeScript("arguments[0].click()", element)
    await locator.evaluate((el: HTMLElement) => el.click());

    this.logger.info(`✓ JS Clicked: ${description}`);
  }

  /**
   * Double-click an element.
   * JAVA EQUIVALENT: Actions actions = new Actions(driver); actions.doubleClick(element).perform();
   */
  async doubleClick(
    locator: Locator,
    description: string = "element"
  ): Promise<void> {
    this.logger.info(`Double-clicking: ${description}`);
    await this.waitUtils.waitForVisible(locator);
    await locator.dblclick();
    this.logger.info(`✓ Double-clicked: ${description}`);
  }

  /**
   * Right-click an element (context menu).
   * JAVA EQUIVALENT: Actions actions = new Actions(driver); actions.contextClick(element).perform();
   */
  async rightClick(
    locator: Locator,
    description: string = "element"
  ): Promise<void> {
    this.logger.info(`Right-clicking: ${description}`);
    await locator.click({ button: "right" });
  }

  // ─── TEXT INPUT ACTIONS ───────────────────────────────────────

  /**
   * Clear a text field and type new text into it.
   *
   * JAVA EQUIVALENT: SeleniumAction.sendKeys(element, text)
   *   In Selenium: element.clear(); element.sendKeys(text);
   *   In Playwright: locator.fill(text); — clear + type in ONE call!
   *
   * @param locator - The input element
   * @param text - Text to enter
   * @param description - Human-readable name for logging
   */
  async fill(
    locator: Locator,
    text: string,
    description: string = "input field"
  ): Promise<void> {
    this.logger.info(`Filling "${description}" with: "${text}"`);

    await this.waitUtils.waitForVisible(locator);

    // fill() clears the field first, then types the text.
    // It's faster than type() — doesn't simulate key-by-key typing.
    await locator.fill(text);

    this.logger.info(`✓ Filled: ${description}`);
  }

  /**
   * Type text CHARACTER BY CHARACTER (simulates real keyboard input).
   * Use this when fill() doesn't trigger JavaScript events on the page
   * (e.g., autocomplete dropdowns, character counters).
   *
   * JAVA EQUIVALENT: element.sendKeys(text) — which also types char-by-char
   *
   * @param locator - The input element
   * @param text - Text to type
   * @param delayMs - Delay between keystrokes in milliseconds (default: 50ms)
   */
  async typeSlowly(
    locator: Locator,
    text: string,
    description: string = "input field",
    delayMs: number = 50
  ): Promise<void> {
    this.logger.info(`Slowly typing into "${description}": "${text}"`);

    await this.waitUtils.waitForVisible(locator);
    await locator.focus();

    // pressSequentially types one character at a time with a delay.
    // This triggers keydown, keypress, keyup events — just like real typing.
    await locator.pressSequentially(text, { delay: delayMs });

    this.logger.info(`✓ Typed into: ${description}`);
  }

  /**
   * Clear the content of an input field.
   * JAVA EQUIVALENT: element.clear()
   */
  async clear(
    locator: Locator,
    description: string = "input field"
  ): Promise<void> {
    this.logger.info(`Clearing: ${description}`);
    await locator.clear();
    this.logger.info(`✓ Cleared: ${description}`);
  }

  /**
   * Press a keyboard key.
   * JAVA EQUIVALENT: element.sendKeys(Keys.ENTER)
   *
   * @param locator - The focused element
   * @param key - Key to press: 'Enter', 'Tab', 'Escape', 'ArrowDown', etc.
   *
   * COMMON KEYS: 'Enter', 'Tab', 'Escape', 'Backspace', 'Delete',
   *              'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
   *              'Control+a' (select all), 'Control+c' (copy)
   */
  async pressKey(locator: Locator, key: string): Promise<void> {
    this.logger.info(`Pressing key: ${key}`);
    await locator.press(key);
  }

  // ─── SELECT/DROPDOWN ACTIONS ──────────────────────────────────

  /**
   * Select an option from a <select> dropdown BY VISIBLE TEXT.
   *
   * JAVA EQUIVALENT: Select select = new Select(element); select.selectByVisibleText(text);
   *
   * @param locator - The <select> element
   * @param text - Visible text of the option to select
   */
  async selectByText(
    locator: Locator,
    text: string,
    description: string = "dropdown"
  ): Promise<void> {
    this.logger.info(`Selecting "${text}" from ${description}`);
    await locator.selectOption({ label: text });
    this.logger.info(`✓ Selected: ${text}`);
  }

  /**
   * Select an option from a <select> dropdown BY VALUE.
   * JAVA EQUIVALENT: new Select(element).selectByValue(value)
   */
  async selectByValue(
    locator: Locator,
    value: string,
    description: string = "dropdown"
  ): Promise<void> {
    this.logger.info(`Selecting by value "${value}" from ${description}`);
    await locator.selectOption({ value });
  }

  // ─── HOVER / MOUSE ACTIONS ────────────────────────────────────

  /**
   * Hover the mouse over an element (triggers CSS :hover state).
   *
   * JAVA EQUIVALENT:
   *   Actions actions = new Actions(driver);
   *   actions.moveToElement(element).perform();
   *
   * Common use case: revealing dropdown menus on hover.
   */
  async hover(
    locator: Locator,
    description: string = "element"
  ): Promise<void> {
    this.logger.info(`Hovering over: ${description}`);
    await this.waitUtils.waitForVisible(locator);
    await locator.hover();
    this.logger.info(`✓ Hovered: ${description}`);
  }

  /**
   * Scroll element into view.
   * JAVA EQUIVALENT: ((JavascriptExecutor) driver).executeScript("arguments[0].scrollIntoView()", element)
   */
  async scrollIntoView(
    locator: Locator,
    description: string = "element"
  ): Promise<void> {
    this.logger.info(`Scrolling into view: ${description}`);
    await locator.scrollIntoViewIfNeeded();
  }

  /**
   * Scroll the entire page by pixels.
   * @param x - Horizontal scroll in pixels (positive = right)
   * @param y - Vertical scroll in pixels (positive = down)
   *
   * EXAMPLE: await actionUtils.scrollPage(0, 500); // Scroll down 500px
   */
  async scrollPage(x: number, y: number): Promise<void> {
    this.logger.info(`Scrolling page by x:${x}, y:${y}`);
    await this.page.mouse.wheel(x, y);
  }

  // ─── GET STATE METHODS ────────────────────────────────────────

  /**
   * Get the visible text of an element.
   * JAVA EQUIVALENT: element.getText()
   *
   * @returns The text content of the element
   */
  async getText(
    locator: Locator,
    description: string = "element"
  ): Promise<string> {
    await this.waitUtils.waitForVisible(locator);
    const text = await locator.innerText();
    this.logger.info(`Got text from ${description}: "${text}"`);
    return text.trim();
    // .trim() removes leading/trailing whitespace — common gotcha!
  }

  /**
   * Get the value of an input field.
   * JAVA EQUIVALENT: element.getAttribute("value") or element.getDomProperty("value")
   */
  async getInputValue(
    locator: Locator,
    description: string = "input"
  ): Promise<string> {
    const value = await locator.inputValue();
    this.logger.info(`Input value of ${description}: "${value}"`);
    return value;
  }

  /**
   * Get an attribute value from an element.
   * JAVA EQUIVALENT: element.getAttribute("href")
   *
   * @param attribute - Attribute name (e.g., 'href', 'src', 'class', 'data-id')
   */
  async getAttribute(
    locator: Locator,
    attribute: string
  ): Promise<string | null> {
    return await locator.getAttribute(attribute);
  }

  /**
   * Check if an element is currently visible on the page.
   * JAVA EQUIVALENT: element.isDisplayed()
   *
   * @returns true if visible, false if hidden/absent
   */
  async isVisible(locator: Locator): Promise<boolean> {
    return await locator.isVisible();
  }

  /**
   * Check if an element is enabled (not disabled).
   * JAVA EQUIVALENT: element.isEnabled()
   */
  async isEnabled(locator: Locator): Promise<boolean> {
    return await locator.isEnabled();
  }

  /**
   * Check if a checkbox or radio button is checked.
   * JAVA EQUIVALENT: element.isSelected()
   */
  async isChecked(locator: Locator): Promise<boolean> {
    return await locator.isChecked();
  }

  /**
   * Count how many elements match a locator.
   * JAVA EQUIVALENT: driver.findElements(by).size()
   *
   * EXAMPLE:
   *   const count = await actionUtils.count(productLocator);
   *   // count = 12 → 12 product cards found
   */
  async count(locator: Locator): Promise<number> {
    const count = await locator.count();
    this.logger.info(`Element count: ${count}`);
    return count;
  }

  // ─── FILE UPLOAD ──────────────────────────────────────────────

  /**
   * Upload a file to a file input element.
   * JAVA EQUIVALENT: element.sendKeys("/path/to/file.txt")
   *
   * @param locator - The <input type="file"> element
   * @param filePath - Absolute or relative path to the file
   */
  async uploadFile(locator: Locator, filePath: string): Promise<void> {
    this.logger.info(`Uploading file: ${filePath}`);
    await locator.setInputFiles(filePath);
    this.logger.info(`✓ File uploaded: ${filePath}`);
  }
}
