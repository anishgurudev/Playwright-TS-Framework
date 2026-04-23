/**
 * ============================================================
 * FILE: utils/RetryUtils.ts
 * ============================================================
 * PURPOSE:
 *   Provides retry logic for operations that may fail due to
 *   transient issues (network blips, slow renders, animations).
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → RetryAnalyzer.java
 *   Your RetryAnalyzer retried WHOLE TESTS when they failed.
 *   RetryUtils goes one step further — it retries INDIVIDUAL
 *   ACTIONS within a test, without needing to re-run the whole test.
 *
 * TWO LEVELS OF RETRY IN THIS FRAMEWORK:
 *
 *   1. TEST-LEVEL RETRY (playwright.config.ts):
 *      → Retries the entire test file when it fails.
 *      → Good for infrastructure issues (browser crash, network).
 *      → Configured via `retries: 2` in playwright.config.ts
 *
 *   2. ACTION-LEVEL RETRY (this file — RetryUtils.ts):
 *      → Retries a specific action/step within a test.
 *      → Good for flaky UI elements (lazy loading, animations).
 *      → Keeps tests faster (no need to restart from the beginning).
 *
 * WHEN TO USE ACTION-LEVEL RETRY:
 *   → Clicking a button that occasionally needs an extra nudge.
 *   → Waiting for dynamically loaded content.
 *   → Interacting with third-party widgets with unpredictable timing.
 *
 * BEGINNER NOTE — GENERICS <T>:
 *   The <T> in `retryAction<T>` means "any type".
 *   It lets the function work with ANY return type:
 *     retryAction<string>(...)  → returns string
 *     retryAction<boolean>(...) → returns boolean
 *     retryAction<void>(...)    → returns nothing
 *   TypeScript infers T automatically from your usage.
 * ============================================================
 */

import { Logger } from "./Logger";

const logger = new Logger("RetryUtils");

// ─── RETRY CONFIGURATION ──────────────────────────────────────────
// Default values — can be overridden per call.
const DEFAULT_MAX_ATTEMPTS = 3; // Try up to 3 times
const DEFAULT_DELAY_MS = 1000; // Wait 1 second between attempts
const DEFAULT_BACKOFF_FACTOR = 2; // Double the delay each retry

// ─── MAIN RETRY FUNCTION ──────────────────────────────────────────

/**
 * Retry an async action up to N times with configurable delays.
 *
 * JAVA EQUIVALENT:
 *   Your RetryAnalyzer.java at the test level.
 *   Also similar to Spring's @Retryable annotation.
 *
 * @param action - The async function to retry
 * @param description - Human-readable name for logging
 * @param maxAttempts - Max number of attempts (default: 3)
 * @param delayMs - Initial wait between retries in ms (default: 1000)
 * @param useExponentialBackoff - Double delay each retry (default: true)
 *
 * HOW IT WORKS:
 *   Attempt 1: runs action()
 *     → If success: returns result ✓
 *     → If fail: waits 1000ms, try again
 *   Attempt 2: runs action() again
 *     → If success: returns result ✓
 *     → If fail: waits 2000ms (doubled), try again
 *   Attempt 3: runs action() again
 *     → If success: returns result ✓
 *     → If fail: throws the final error ✗
 *
 * EXAMPLE USAGE:
 *   const result = await retryAction(
 *     async () => await page.locator('.product').count(),
 *     'get product count',
 *     3,
 *     500
 *   );
 */
export async function retryAction<T>(
  action: () => Promise<T>,
  description: string = "action",
  maxAttempts: number = DEFAULT_MAX_ATTEMPTS,
  delayMs: number = DEFAULT_DELAY_MS,
  useExponentialBackoff: boolean = true
): Promise<T> {
  let lastError: Error | unknown;
  let currentDelay = delayMs;

  // Loop through attempts. `attempt` starts at 1.
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      logger.info(`[Attempt ${attempt}/${maxAttempts}] Trying: ${description}`);

      // Try executing the action.
      const result = await action();

      // If we get here, it succeeded!
      if (attempt > 1) {
        logger.info(
          `✓ "${description}" succeeded on attempt ${attempt}/${maxAttempts}`
        );
      }
      return result; // Return the successful result.
    } catch (error) {
      // Action threw an error. Save it for later.
      lastError = error;

      logger.warn(
        `✗ Attempt ${attempt}/${maxAttempts} failed for "${description}": ${
          error instanceof Error ? error.message : String(error)
        }`
      );

      // Don't wait after the LAST attempt — just throw.
      if (attempt === maxAttempts) {
        break; // Exit the loop, fall through to throw below.
      }

      // Wait before the next attempt.
      logger.info(`   Waiting ${currentDelay}ms before retry...`);
      await sleep(currentDelay);

      // EXPONENTIAL BACKOFF: double the delay each time.
      // Why? Gives the system more time to recover.
      // 1s → 2s → 4s → 8s (for 4 attempts)
      if (useExponentialBackoff) {
        currentDelay *= DEFAULT_BACKOFF_FACTOR;
      }
    }
  }

  // All attempts failed. Throw the last error with context.
  logger.error(
    `✗ All ${maxAttempts} attempts failed for "${description}". Throwing last error.`
  );

  throw new Error(
    `RetryUtils: "${description}" failed after ${maxAttempts} attempts. ` +
      `Last error: ${
        lastError instanceof Error ? lastError.message : String(lastError)
      }`
  );
}

// ─── RETRY WITH FALLBACK ──────────────────────────────────────────

/**
 * Retry an action, and if ALL retries fail, run a fallback instead.
 *
 * JAVA EQUIVALENT: try { ... } catch { fallback() }
 *
 * Use this when you have a Plan B action.
 *
 * EXAMPLE:
 *   await retryWithFallback(
 *     async () => await page.click('.primary-checkout-btn'),  // Plan A
 *     async () => await page.click('.secondary-checkout-btn'), // Plan B
 *     'checkout button'
 *   );
 *
 * @param action - Primary action to try
 * @param fallback - Backup action if primary fails all retries
 * @param description - For logging
 * @param maxAttempts - Retries for the primary action
 */
export async function retryWithFallback<T>(
  action: () => Promise<T>,
  fallback: () => Promise<T>,
  description: string = "action",
  maxAttempts: number = DEFAULT_MAX_ATTEMPTS
): Promise<T> {
  try {
    // Try the main action with retries.
    return await retryAction(action, description, maxAttempts);
  } catch {
    // Main action failed all retries. Try the fallback.
    logger.warn(`Primary action failed. Executing fallback for: ${description}`);

    try {
      return await fallback();
    } catch (fallbackError) {
      throw new Error(
        `Both primary and fallback failed for "${description}". ` +
          `Fallback error: ${
            fallbackError instanceof Error
              ? fallbackError.message
              : String(fallbackError)
          }`
      );
    }
  }
}

// ─── RETRY UNTIL CONDITION ────────────────────────────────────────

/**
 * Keep retrying until a condition returns true, or max attempts reached.
 *
 * Different from retryAction: this one doesn't need the action to throw.
 * It keeps retrying until your condition is satisfied.
 *
 * JAVA EQUIVALENT: while loop with a boolean check and sleep.
 *
 * @param conditionFn - Returns true when the desired state is reached
 * @param description - For logging
 * @param maxAttempts - Max number of checks
 * @param intervalMs - Time between checks
 *
 * EXAMPLE:
 *   // Keep checking until cart shows 3 items
 *   const success = await retryUntil(
 *     async () => (await cartCount.textContent()) === '3',
 *     'cart count equals 3'
 *   );
 */
export async function retryUntil(
  conditionFn: () => Promise<boolean>,
  description: string = "condition",
  maxAttempts: number = 10,
  intervalMs: number = 500
): Promise<boolean> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    logger.info(
      `[Check ${attempt}/${maxAttempts}] Checking: ${description}`
    );

    const result = await conditionFn();

    if (result) {
      logger.info(`✓ Condition met: "${description}"`);
      return true;
    }

    if (attempt < maxAttempts) {
      await sleep(intervalMs);
    }
  }

  logger.warn(
    `Condition "${description}" not met after ${maxAttempts} attempts.`
  );
  return false; // Return false instead of throwing — callers can decide what to do.
}

// ─── HELPER ──────────────────────────────────────────────────────

/**
 * Simple sleep (pause) function.
 *
 * JAVA EQUIVALENT: Thread.sleep(milliseconds)
 *
 * NOTE: Use this only inside retry/wait logic.
 * DON'T use it directly in test/page code!
 *
 * @param ms - Milliseconds to wait
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
