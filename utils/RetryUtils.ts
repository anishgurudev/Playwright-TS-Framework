/**
 * FILE: utils/RetryUtils.ts
 * Action-level retry with exponential backoff.
 * JAVA EQUIVALENT: RetryAnalyzer.java (but for individual actions, not whole tests)
 */

import { Logger } from './Logger';

const logger = new Logger('RetryUtils');

export async function retryAction<T>(
  action:                () => Promise<T>,
  description:           string  = 'action',
  maxAttempts:           number  = 3,
  delayMs:               number  = 1000,
  useExponentialBackoff: boolean = true
): Promise<T> {
  let lastError: unknown;
  let currentDelay = delayMs;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      logger.info(`[Attempt ${attempt}/${maxAttempts}] ${description}`);
      const result = await action();
      if (attempt > 1) logger.info(`✓ "${description}" succeeded on attempt ${attempt}`);
      return result;
    } catch (error) {
      lastError = error;
      logger.warn(`✗ Attempt ${attempt}/${maxAttempts} failed for "${description}": ${String(error)}`);
      if (attempt === maxAttempts) break;
      logger.info(`   Waiting ${currentDelay}ms before retry...`);
      await sleep(currentDelay);
      if (useExponentialBackoff) currentDelay *= 2;
    }
  }

  throw new Error(
    `RetryUtils: "${description}" failed after ${maxAttempts} attempts. ` +
    `Last error: ${lastError instanceof Error ? lastError.message : String(lastError)}`
  );
}

export async function retryWithFallback<T>(
  action:      () => Promise<T>,
  fallback:    () => Promise<T>,
  description: string = 'action',
  maxAttempts: number = 3
): Promise<T> {
  try {
    return await retryAction(action, description, maxAttempts);
  } catch {
    logger.warn(`Primary failed. Executing fallback for: ${description}`);
    return await fallback();
  }
}

export async function retryUntil(
  conditionFn:  () => Promise<boolean>,
  description:  string = 'condition',
  maxAttempts:  number = 10,
  intervalMs:   number = 500
): Promise<boolean> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (await conditionFn()) { logger.info(`✓ Condition met: "${description}"`); return true; }
    if (attempt < maxAttempts) await sleep(intervalMs);
  }
  logger.warn(`Condition "${description}" not met after ${maxAttempts} attempts.`);
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
