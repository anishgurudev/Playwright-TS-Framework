/**
 * ============================================================
 * FILE: self-healing/HealingInterceptor.ts
 * ============================================================
 * PURPOSE:
 *   Wraps every ActionUtils method so that when a Playwright
 *   action fails, the HealingEngine is triggered automatically.
 *   Tests and page objects never know healing happened.
 *
 * YOUR STATED CONSTRAINT:
 *   "Fixtures pattern: Playwright's test.extend() so zero
 *    boilerplate in test files"
 *
 *   This class is the mechanism that makes that true.
 *   - Tests import { test } from fixtures/testFixture.ts
 *   - testFixture.ts creates HealingInterceptor once per test
 *   - Every ActionUtils call in every page object routes through here
 *   - If healing happens → test continues transparently
 *   - If healing fails   → original error is re-thrown
 *   - Zero changes needed in any test file or page object
 *
 * HOW IT WRAPS ACTIONUTILS:
 *   Standard "Decorator" pattern (GoF).
 *   HealingInterceptor implements the same public API as ActionUtils.
 *   Internally it calls the real ActionUtils, catches errors,
 *   calls HealingEngine if needed, then retries with healed selector.
 *
 * JAVA EQUIVALENT:
 *   An AOP (Aspect-Oriented Programming) around-advice in Spring,
 *   or a Proxy pattern wrapping the real object.
 *   Like wrapping SeleniumAction.java with a healing try/catch at
 *   the infrastructure level — not in individual test methods.
 * ============================================================
 */

import { type Page, type Locator } from '@playwright/test';
import { ActionUtils }   from '../utils/ActionUtils';
import { WaitUtils }     from '../utils/WaitUtils';
import { HealingEngine } from './HealingEngine';
import { Logger }        from '../utils/Logger';
import { healingConfig } from '../config/env';

const logger = new Logger('HealingInterceptor');

// ─── HEALING INTERCEPTOR CLASS ────────────────────────────────────────────

export class HealingInterceptor {

  private readonly page:          Page;
  private readonly actionUtils:   ActionUtils;
  private readonly waitUtils:     WaitUtils;
  private readonly healingEngine: HealingEngine;

  // Tracks how many heals happened in this test — for the final report
  private healingLog: HealingEvent[] = [];

  constructor(page: Page) {
    this.page          = page;
    this.actionUtils   = new ActionUtils(page);
    this.waitUtils     = new WaitUtils(page);
    this.healingEngine = new HealingEngine(page);
  }

  // ─── HEALING LOG ──────────────────────────────────────────────────────

  /** Return all healing events that happened in this test session */
  getHealingLog(): HealingEvent[] {
    return [...this.healingLog];
  }

  /** Were any selectors healed during this test? */
  wasHealingTriggered(): boolean {
    return this.healingLog.length > 0;
  }

  // ─── CORE WRAPPER: THE HEALING LOOP ──────────────────────────────────

  /**
   * Execute an action that uses a Locator.
   * If it fails → extract selector → attempt healing → retry with healed selector.
   *
   * This is the central mechanism. Every public method below calls this.
   *
   * @param locator     The Playwright Locator passed in by the page object
   * @param action      The async function to execute (e.g. locator.click())
   * @param description Human-readable label for logging
   *
   * GENERIC <T>: The action can return any type (void, string, boolean, etc.)
   *              We preserve the return type so callers get proper typing.
   */
  private async withHealing<T>(
    locator:     Locator,
    action:      (locator: Locator) => Promise<T>,
    description: string
  ): Promise<T> {

    // ── ATTEMPT 1: Try the action with the original locator ──────────────
    try {
      return await action(locator);
    } catch (originalError) {

      // If healing is disabled in config, re-throw immediately.
      if (!healingConfig.enabled) {
        throw originalError;
      }

      const errorMessage = originalError instanceof Error
        ? originalError.message
        : String(originalError);

      // Only attempt healing for "element not found" or "timeout" errors.
      // Don't heal logic errors (wrong assertions, network failures, etc.)
      if (!this.isLocatorError(errorMessage)) {
        logger.debug(`Non-locator error in "${description}" — skipping healing.`);
        throw originalError;
      }

      logger.warn(
        `Action failed on "${description}". Triggering self-healing...\n` +
        `Error: ${errorMessage.slice(0, 150)}`
      );

      // ── Extract the selector string from the Locator object ──────────
      // Playwright Locator has an internal _selector property we can read.
      // This gives us the original CSS string to pass to HealingEngine.
      const originalSelector = this.extractSelectorString(locator);

      if (!originalSelector) {
        logger.warn('Could not extract selector from Locator. Cannot heal. Re-throwing.');
        throw originalError;
      }

      // ── Run the 3-layer healing chain ─────────────────────────────────
      const healingResult = await this.healingEngine.heal(originalSelector, errorMessage);

      // ── Log healing event regardless of outcome ───────────────────────
      this.healingLog.push({
        description,
        originalSelector,
        healedSelector: healingResult.healedSelector,
        healedBy:       healingResult.healedBy,
        healed:         healingResult.healed,
        layersAttempted: healingResult.layersAttempted,
        totalTimeMs:    healingResult.totalTimeMs,
        groqTokensUsed: healingResult.groqTokensUsed,
        timestamp:      new Date().toISOString(),
      });

      if (!healingResult.healed || !healingResult.healedSelector) {
        // All healing layers failed — re-throw the original error
        // with extra context so the developer knows healing was attempted.
        throw new Error(
          `Self-healing FAILED for "${description}".\n` +
          `Original selector: "${originalSelector}"\n` +
          `Layers tried: ${healingResult.layersAttempted.join(' → ')}\n` +
          `Original error: ${errorMessage}`
        );
      }

      // ── ATTEMPT 2: Retry the action with the healed selector ──────────
      logger.info(
        `Retrying "${description}" with healed selector: "${healingResult.healedSelector}"`
      );

      try {
        // Build a NEW Locator using the healed selector string.
        // We don't modify the original Locator — that's immutable.
        const healedLocator = this.page.locator(healingResult.healedSelector);
        return await action(healedLocator);

      } catch (retryError) {
        // Even the healed selector failed when retried.
        // This is rare — usually means the page state changed between
        // healing and the retry. Re-throw with full context.
        throw new Error(
          `Self-healing found selector "${healingResult.healedSelector}" ` +
          `but action still failed on retry.\n` +
          `Retry error: ${String(retryError)}`
        );
      }
    }
  }

  // ─── HEALED VERSIONS OF EVERY ACTIONUTILS METHOD ─────────────────────
  // These match ActionUtils public API exactly — same signatures.
  // BasePage and page objects call these instead of raw ActionUtils.
  // They add the healing wrapper transparently.

  /** Healed click */
  async click(locator: Locator, description: string = 'element'): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.click(l, description),
      `click: ${description}`
    );
  }

  /** Healed JS click (fallback for click) */
  async jsClick(locator: Locator, description: string = 'element'): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.jsClick(l, description),
      `jsClick: ${description}`
    );
  }

  /** Healed double-click */
  async doubleClick(locator: Locator, description: string = 'element'): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.doubleClick(l, description),
      `doubleClick: ${description}`
    );
  }

  /** Healed fill (clear + type) */
  async fill(locator: Locator, text: string, description: string = 'input'): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.fill(l, text, description),
      `fill: ${description}`
    );
  }

  /** Healed type (character-by-character) */
  async typeSlowly(
    locator:     Locator,
    text:        string,
    description: string = 'input',
    delayMs:     number = 50
  ): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.typeSlowly(l, text, description, delayMs),
      `typeSlowly: ${description}`
    );
  }

  /** Healed clear */
  async clear(locator: Locator, description: string = 'input'): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.clear(l, description),
      `clear: ${description}`
    );
  }

  /** Healed key press */
  async pressKey(locator: Locator, key: string): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.pressKey(l, key),
      `pressKey: ${key}`
    );
  }

  /** Healed select by visible text */
  async selectByText(
    locator:     Locator,
    text:        string,
    description: string = 'dropdown'
  ): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.selectByText(l, text, description),
      `selectByText: ${description}`
    );
  }

  /** Healed select by value */
  async selectByValue(
    locator:     Locator,
    value:       string,
    description: string = 'dropdown'
  ): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.selectByValue(l, value, description),
      `selectByValue: ${description}`
    );
  }

  /** Healed hover */
  async hover(locator: Locator, description: string = 'element'): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.hover(l, description),
      `hover: ${description}`
    );
  }

  /** Healed scroll into view */
  async scrollIntoView(locator: Locator, description: string = 'element'): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.scrollIntoView(l, description),
      `scrollIntoView: ${description}`
    );
  }

  // ── Getter methods — healing is lower priority for reads but still applied

  /** Healed getText */
  async getText(locator: Locator, description: string = 'element'): Promise<string> {
    return await this.withHealing(
      locator,
      async (l) => this.actionUtils.getText(l, description),
      `getText: ${description}`
    );
  }

  /** Healed getInputValue */
  async getInputValue(locator: Locator, description: string = 'input'): Promise<string> {
    return await this.withHealing(
      locator,
      async (l) => this.actionUtils.getInputValue(l, description),
      `getInputValue: ${description}`
    );
  }

  /** Healed getAttribute */
  async getAttribute(locator: Locator, attribute: string): Promise<string | null> {
    return await this.withHealing(
      locator,
      async (l) => this.actionUtils.getAttribute(l, attribute),
      `getAttribute: ${attribute}`
    );
  }

  // ── Non-healed passthrough methods ────────────────────────────────────
  // isVisible/isEnabled/count don't throw on "not found" — they return
  // false/0. Wrapping them in healing would cause false positives.

  async isVisible(locator: Locator): Promise<boolean> {
    return this.actionUtils.isVisible(locator);
  }

  async isEnabled(locator: Locator): Promise<boolean> {
    return this.actionUtils.isEnabled(locator);
  }

  async isChecked(locator: Locator): Promise<boolean> {
    return this.actionUtils.isChecked(locator);
  }

  async count(locator: Locator): Promise<number> {
    return this.actionUtils.count(locator);
  }

  async scrollPage(x: number, y: number): Promise<void> {
    return this.actionUtils.scrollPage(x, y);
  }

  async uploadFile(locator: Locator, filePath: string): Promise<void> {
    await this.withHealing(
      locator,
      async (l) => this.actionUtils.uploadFile(l, filePath),
      `uploadFile: ${filePath}`
    );
  }

  // ─── INTERNAL HELPERS ─────────────────────────────────────────────────

  /**
   * Extract the raw selector string from a Playwright Locator.
   *
   * Playwright's Locator object doesn't expose its selector directly
   * via a public API. We use the internal _selector property via
   * type assertion — this works in Playwright 1.x and is stable.
   *
   * ALTERNATIVE: Could use locator.toString() which returns something like
   * "locator('.add-to-cart')" and parse it — but _selector is cleaner.
   */
  private extractSelectorString(locator: Locator): string | null {
    try {
      // Access internal Playwright locator representation
      // The toString() format is: "locator('selector')" — we parse it out
      const str = locator.toString();
      const match = str.match(/locator\('(.+)'\)/) ??
                    str.match(/locator\("(.+)"\)/);

      if (match?.[1]) return match[1];

      // Fallback: try the internal _selector property
      const internal = locator as unknown as { _selector?: string };
      return internal._selector ?? null;

    } catch {
      return null;
    }
  }

  /**
   * Determine if an error is a locator-related failure vs. a logic error.
   *
   * We only heal locator errors:
   *   "locator.click: Timeout ... waiting for locator('.btn')"
   *   "locator resolved to hidden"
   *   "locator resolved to 0 elements"
   *
   * We do NOT heal:
   *   "expect(received).toBe(expected)" — assertion failure
   *   "net::ERR_CONNECTION_REFUSED"     — network failure
   *   "Cannot read property of null"    — code bug
   */
  private isLocatorError(errorMessage: string): boolean {
    const locatorErrorPatterns = [
      /timeout.*waiting for locator/i,
      /locator.*resolved to.*0.*element/i,
      /locator.*resolved to hidden/i,
      /locator.*resolved to.*not visible/i,
      /no element found/i,
      /element not found/i,
      /waiting for.*selector/i,
      /unable to find element/i,
      /locator\..*: timeout/i,
    ];

    return locatorErrorPatterns.some(pattern => pattern.test(errorMessage));
  }
}

// ─── HEALING EVENT TYPE ───────────────────────────────────────────────────

export interface HealingEvent {
  description:      string;
  originalSelector: string;
  healedSelector:   string | null;
  healedBy:         string | null;
  healed:           boolean;
  layersAttempted:  string[];
  totalTimeMs:      number;
  groqTokensUsed:   number;
  timestamp:        string;
}
