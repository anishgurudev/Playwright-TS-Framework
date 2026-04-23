/**
 * ============================================================
 * FILE: utils/WaitUtils.ts
 * ============================================================
 * PURPOSE:
 *   Contains ALL waiting strategies for elements and page states.
 *   This is the solution to "flaky tests" — tests that sometimes
 *   pass and sometimes fail due to timing issues.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → WaitUtils.java + WaitUtil.java
 *   (You had two wait files — here we consolidate into one.)
 *
 * FLAKINESS EXPLAINED:
 *   Flaky tests are the #1 pain point in UI automation.
 *   They happen when your test moves faster than the browser:
 *
 *   Browser: "Loading product list... (takes 2 seconds)"
 *   Test:    "Where's the product?! It's not there! FAIL."  ← Too fast!
 *
 *   The fix: WAIT for the element before interacting with it.
 *
 * PLAYWRIGHT vs SELENIUM WAITING:
 *   ─────────────────────────────────────────────────────────
 *   SELENIUM:                       PLAYWRIGHT:
 *   ─────────────────────────────────────────────────────────
 *   Implicit waits (global)     →   Per-action auto-waits
 *   Thread.sleep(2000) ← BAD   →   waitFor() with conditions
 *   WebDriverWait + ExpectedCond →  locator.waitFor({state:...})
 *   ─────────────────────────────────────────────────────────
 *
 *   Key insight: Playwright's locator.click() already waits!
 *   But sometimes you need EXPLICIT waits for page state
 *   (animations, API responses, conditional rendering).
 *
 * STALE ELEMENT HANDLING:
 *   In Selenium, after a page updates, WebElement references
 *   become "stale" — you get StaleElementReferenceException.
 *
 *   In Playwright, Locators are LAZY — they re-query the DOM
 *   every time you use them. No stale element errors!
 *   This is one of Playwright's biggest advantages over Selenium.
 * ============================================================
 */

import { type Page, type Locator } from "@playwright/test";
import { Logger } from "./Logger";

export class WaitUtils {
  private readonly page: Page;
  private readonly logger: Logger;

  // Default timeout for waits (in milliseconds)
  private readonly DEFAULT_TIMEOUT = 10_000; // 10 seconds

  constructor(page: Page) {
    this.page = page;
    this.logger = new Logger("WaitUtils");
  }

  // ─── ELEMENT STATE WAITS ──────────────────────────────────────

  /**
   * Wait until an element is VISIBLE on the page.
   *
   * JAVA EQUIVALENT:
   *   WebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(10));
   *   wait.until(ExpectedConditions.visibilityOfElementLocated(by));
   *
   * @param locator - The element to wait for
   * @param timeout - Max wait time in ms (default: 10 seconds)
   *
   * WHAT "VISIBLE" MEANS IN PLAYWRIGHT:
   *   Element is attached to DOM AND has non-zero bounding box.
   *   An element with display:none or visibility:hidden is NOT visible.
   */
  async waitForVisible(
    locator: Locator,
    timeout: number = this.DEFAULT_TIMEOUT
  ): Promise<void> {
    this.logger.info(`Waiting for element to be visible...`);

    await locator.waitFor({
      state: "visible", // Wait for visible state
      timeout,
    });
  }

  /**
   * Wait until an element is HIDDEN or REMOVED from the DOM.
   *
   * JAVA EQUIVALENT:
   *   wait.until(ExpectedConditions.invisibilityOf(element));
   *
   * Common use cases:
   *   - Loading spinner disappears
   *   - Modal closes
   *   - Error message is dismissed
   */
  async waitForHidden(
    locator: Locator,
    timeout: number = this.DEFAULT_TIMEOUT
  ): Promise<void> {
    this.logger.info(`Waiting for element to be hidden...`);

    await locator.waitFor({
      state: "hidden", // Waits until hidden OR removed from DOM
      timeout,
    });
  }

  /**
   * Wait until an element is ATTACHED to the DOM.
   * (May still be hidden, but exists in the DOM tree.)
   *
   * JAVA EQUIVALENT:
   *   wait.until(ExpectedConditions.presenceOfElementLocated(by));
   */
  async waitForAttached(
    locator: Locator,
    timeout: number = this.DEFAULT_TIMEOUT
  ): Promise<void> {
    await locator.waitFor({ state: "attached", timeout });
  }

  /**
   * Wait until an element is DETACHED (removed from DOM).
   *
   * JAVA EQUIVALENT:
   *   wait.until(ExpectedConditions.stalenessOf(element));
   */
  async waitForDetached(
    locator: Locator,
    timeout: number = this.DEFAULT_TIMEOUT
  ): Promise<void> {
    await locator.waitFor({ state: "detached", timeout });
  }

  /**
   * Wait until an element is ENABLED (not disabled).
   *
   * JAVA EQUIVALENT:
   *   wait.until(ExpectedConditions.elementToBeClickable(by));
   *
   * Common use case: Submit button starts disabled,
   * becomes enabled after form is filled.
   */
  async waitForEnabled(
    locator: Locator,
    timeout: number = this.DEFAULT_TIMEOUT
  ): Promise<void> {
    this.logger.info(`Waiting for element to be enabled...`);

    // Playwright doesn't have a direct "waitForEnabled".
    // We poll with a custom condition using waitFor with a function.
    await locator.waitFor({ state: "visible", timeout });

    // Then wait until isEnabled() returns true.
    // This polls repeatedly until timeout.
    await this.waitForCondition(
      async () => await locator.isEnabled(),
      `element to be enabled`,
      timeout
    );
  }

  // ─── TEXT / CONTENT WAITS ─────────────────────────────────────

  /**
   * Wait until an element has specific text content.
   *
   * JAVA EQUIVALENT:
   *   wait.until(ExpectedConditions.textToBePresentInElement(element, text));
   *
   * @param locator - Element to check
   * @param text - Expected text (exact match)
   */
  async waitForText(
    locator: Locator,
    text: string,
    timeout: number = this.DEFAULT_TIMEOUT
  ): Promise<void> {
    this.logger.info(`Waiting for element to contain text: "${text}"`);

    // Playwright's hasText filter re-evaluates continuously.
    await locator.filter({ hasText: text }).waitFor({ timeout });
  }

  /**
   * Wait until an element's attribute matches a value.
   *
   * JAVA EQUIVALENT:
   *   wait.until(ExpectedConditions.attributeContains(element, attr, value));
   *
   * EXAMPLE: Wait until a class contains 'active'
   *   await waitUtils.waitForAttribute(tab, 'class', 'active');
   */
  async waitForAttribute(
    locator: Locator,
    attribute: string,
    expectedValue: string,
    timeout: number = this.DEFAULT_TIMEOUT
  ): Promise<void> {
    this.logger.info(
      `Waiting for attribute "${attribute}" to contain "${expectedValue}"`
    );

    await this.waitForCondition(
      async () => {
        const value = await locator.getAttribute(attribute);
        return value !== null && value.includes(expectedValue);
      },
      `attribute "${attribute}" to contain "${expectedValue}"`,
      timeout
    );
  }

  // ─── PAGE STATE WAITS ─────────────────────────────────────────

  /**
   * Wait for the page to reach a specific load state.
   *
   * JAVA EQUIVALENT: No direct equivalent in Selenium!
   * (Selenium only had implicit/explicit waits, not page-state waits.)
   *
   * @param state - 'load' | 'domcontentloaded' | 'networkidle'
   *
   * STATES EXPLAINED:
   *   'domcontentloaded' → HTML parsed, scripts not necessarily done. FAST.
   *   'load'             → All resources (images, CSS, JS) loaded. MEDIUM.
   *   'networkidle'      → No network requests for 500ms. SLOW but thorough.
   */
  async waitForPageLoad(
    state: "load" | "domcontentloaded" | "networkidle" = "domcontentloaded"
  ): Promise<void> {
    this.logger.info(`Waiting for page load state: ${state}`);
    await this.page.waitForLoadState(state);
  }

  /**
   * Wait for a URL to match a pattern.
   *
   * JAVA EQUIVALENT:
   *   wait.until(ExpectedConditions.urlContains("/checkout"));
   *
   * @param urlPattern - String, RegExp, or URL pattern to match
   *
   * EXAMPLE:
   *   await waitUtils.waitForURL('/checkout'); // Wait for checkout page
   */
  async waitForURL(
    urlPattern: string | RegExp,
    timeout: number = this.DEFAULT_TIMEOUT
  ): Promise<void> {
    this.logger.info(`Waiting for URL to match: ${urlPattern}`);
    await this.page.waitForURL(urlPattern, { timeout });
  }

  /**
   * Wait for a network request matching a URL pattern.
   *
   * JAVA EQUIVALENT: No equivalent in Selenium!
   * This is Playwright-exclusive — very powerful for SPA testing.
   *
   * @param urlPattern - URL substring or RegExp to match
   *
   * EXAMPLE: Wait for product list API to respond before asserting
   *   await waitUtils.waitForNetworkResponse('/api/products');
   */
  async waitForNetworkResponse(
    urlPattern: string | RegExp,
    timeout: number = this.DEFAULT_TIMEOUT
  ): Promise<void> {
    this.logger.info(`Waiting for network response: ${urlPattern}`);
    await this.page.waitForResponse(urlPattern, { timeout });
  }

  // ─── COUNT WAITS ──────────────────────────────────────────────

  /**
   * Wait until a locator matches at least N elements.
   *
   * JAVA EQUIVALENT:
   *   wait.until(ExpectedConditions.numberOfElementsToBeMoreThan(by, count-1))
   *
   * @param locator - The locator for repeated elements
   * @param count - Minimum number of elements expected
   *
   * EXAMPLE:
   *   // Wait for at least 5 product cards to appear
   *   await waitUtils.waitForCount(productLocator, 5);
   */
  async waitForCount(
    locator: Locator,
    count: number,
    timeout: number = this.DEFAULT_TIMEOUT
  ): Promise<void> {
    this.logger.info(`Waiting for at least ${count} elements...`);

    await this.waitForCondition(
      async () => (await locator.count()) >= count,
      `element count to be at least ${count}`,
      timeout
    );
  }

  // ─── LOADING SPINNER WAIT ─────────────────────────────────────

  /**
   * Wait for a loading spinner/overlay to disappear.
   *
   * Very common in e-commerce: clicking "Add to Cart" shows a spinner,
   * then the cart updates. You must wait for the spinner to go away
   * before asserting the cart updated!
   *
   * JAVA EQUIVALENT:
   *   wait.until(ExpectedConditions.invisibilityOfElementLocated(spinnerBy));
   *
   * @param spinnerLocator - The loading spinner element
   * @param timeout - Max wait (default: 15 seconds, spinners can be slow)
   */
  async waitForSpinnerToDisappear(
    spinnerLocator: Locator,
    timeout: number = 15_000
  ): Promise<void> {
    this.logger.info(`Waiting for loading spinner to disappear...`);

    // First check if spinner even EXISTS — it might already be gone.
    const isVisible = await spinnerLocator.isVisible();
    if (!isVisible) {
      this.logger.info("Spinner not visible, continuing...");
      return; // Exit early — no need to wait.
    }

    // Spinner IS visible, so wait for it to hide.
    await this.waitForHidden(spinnerLocator, timeout);
    this.logger.info("✓ Spinner disappeared.");
  }

  // ─── FIXED TIME DELAY (USE SPARINGLY!) ────────────────────────

  /**
   * Wait for a fixed number of milliseconds.
   *
   * JAVA EQUIVALENT: Thread.sleep(milliseconds) ← BAD PRACTICE
   *
   * ⚠️  WARNING: This is a CODE SMELL.
   * Fixed delays make tests SLOW and still UNRELIABLE.
   * Use this ONLY as a last resort when nothing else works
   * (e.g., third-party widget with unpredictable timing).
   *
   * BETTER ALTERNATIVES:
   *   - waitForVisible() — wait for an element
   *   - waitForNetworkResponse() — wait for an API call
   *   - waitForURL() — wait for navigation
   *
   * @param milliseconds - How long to wait
   */
  async wait(milliseconds: number): Promise<void> {
    this.logger.warn(
      `⚠️  Using fixed wait: ${milliseconds}ms. Consider replacing with condition-based wait.`
    );
    await this.page.waitForTimeout(milliseconds);
  }

  // ─── CUSTOM CONDITION WAIT ────────────────────────────────────

  /**
   * Wait until a custom condition (your own function) returns true.
   *
   * JAVA EQUIVALENT:
   *   wait.until(driver -> yourCondition()); // Lambda in ExpectedConditions
   *
   * This is the most FLEXIBLE wait — use when built-in waits don't cover your case.
   *
   * @param conditionFn - An async function that returns true when condition is met
   * @param description - Human-readable description for logging
   * @param timeout - Max wait time in ms
   * @param pollInterval - How often to check the condition (default: 500ms)
   *
   * HOW IT WORKS:
   *   It calls conditionFn() every 500ms.
   *   When conditionFn() returns true → done!
   *   If timeout reached and still false → throws Error.
   *
   * EXAMPLE:
   *   await waitUtils.waitForCondition(
   *     async () => (await cartLocator.textContent()) === '3',
   *     'cart count to equal 3'
   *   );
   */
  async waitForCondition(
    conditionFn: () => Promise<boolean>,
    description: string = "condition",
    timeout: number = this.DEFAULT_TIMEOUT,
    pollInterval: number = 500 // Check every 500ms
  ): Promise<void> {
    this.logger.info(`Waiting for: ${description}`);

    const startTime = Date.now(); // Record when we started waiting

    while (true) {
      // Check if the condition is now true.
      const result = await conditionFn();

      if (result) {
        this.logger.info(`✓ Condition met: ${description}`);
        return; // Condition is true! Exit the wait.
      }

      // Check if we've exceeded the timeout.
      const elapsed = Date.now() - startTime;
      if (elapsed >= timeout) {
        // We waited too long — throw an error with a helpful message.
        throw new Error(
          `Timeout: Waited ${timeout}ms for "${description}" but condition was never met.`
        );
      }

      // Wait before checking again (to avoid hammering the browser).
      // JAVA EQUIVALENT: Thread.sleep(pollInterval)
      await this.page.waitForTimeout(pollInterval);
    }
  }
}
