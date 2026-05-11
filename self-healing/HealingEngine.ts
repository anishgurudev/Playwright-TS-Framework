/**
 * ============================================================
 * FILE: self-healing/HealingEngine.ts
 * ============================================================
 * PURPOSE:
 *   Orchestrates the complete self-healing loop for a failed locator.
 *   Tries layers in order — stops as soon as one succeeds.
 *
 * YOUR STATED STRATEGY (exactly implemented here):
 *   "Multi-selector fallback chain → AI suggestion → validate → store"
 *
 * THE 3-LAYER CHAIN:
 *
 *   ┌──────────────────────────────────────────────────────┐
 *   │  LAYER 1 — Stored Healed Selectors (FREE, INSTANT)  │
 *   │  Check HealingStore for this selector + page combo.  │
 *   │  If found + success rate ≥ 50% → use immediately.    │
 *   │  No DOM analysis. No API call. Zero cost.            │
 *   └──────────────────┬───────────────────────────────────┘
 *                      │ not found or low success rate
 *                      ▼
 *   ┌──────────────────────────────────────────────────────┐
 *   │  LAYER 2 — Auto-Generated Fallback Chain (FREE)      │
 *   │  DOMAnalyzer generates candidates from DOM patterns.  │
 *   │  Tries: data-testid, aria-label, name, role, class.  │
 *   │  No API call. Pure DOM inspection.                    │
 *   └──────────────────┬───────────────────────────────────┘
 *                      │ all candidates failed
 *                      ▼
 *   ┌──────────────────────────────────────────────────────┐
 *   │  LAYER 3 — Groq AI Suggestion (PAID, LAST RESORT)   │
 *   │  Sends DOM + context to Groq. Gets ranked selectors. │
 *   │  Validates each. Stores the one that works.          │
 *   │  Cost: ~1000 tokens per healing event.               │
 *   └──────────────────────────────────────────────────────┘
 *
 * JAVA EQUIVALENT:
 *   A multi-catch block where you try increasingly expensive
 *   recovery strategies before re-throwing the exception.
 * ============================================================
 */

import { type Page } from '@playwright/test';
import { DOMAnalyzer, type FailureContext } from './DOMAnalyzer';
import { SelectorHealer } from './SelectorHealer';
import { JsonSelectorStore, type ISelectorStore } from './HealingStore';
import { Logger } from '../utils/Logger';
import { healingConfig } from '../config/env';

const logger = new Logger('HealingEngine');

// ─── TYPES ────────────────────────────────────────────────────────────────

/** The outcome of one complete healing attempt */
export interface HealingResult {
  healed:           boolean;         // Was a working selector found?
  healedSelector:   string | null;   // The selector that worked (null if healing failed)
  healedBy:         HealedBy | null; // Which layer healed it
  layersAttempted:  HealedBy[];      // All layers that were tried
  context:          FailureContext;  // Full failure context (for reporting)
  totalTimeMs:      number;          // Total healing time
  groqTokensUsed:   number;          // 0 if healed before Layer 3
}

type HealedBy = 'stored' | 'fallback-chain' | 'groq-ai';

// Minimum success rate for a stored selector to be trusted.
// Below this, we re-run the healing process to find a better one.
const MIN_STORED_SUCCESS_RATE = 0.5;

// ─── HEALING ENGINE CLASS ─────────────────────────────────────────────────

export class HealingEngine {

  private readonly page:     Page;
  private readonly analyzer: DOMAnalyzer;
  private readonly healer:   SelectorHealer;
  private readonly store:    ISelectorStore;
  // ISelectorStore interface → swap to DB without changing this class

  constructor(page: Page, store?: ISelectorStore) {
    this.page     = page;
    this.analyzer = new DOMAnalyzer(page);
    this.healer   = new SelectorHealer();

    // Use injected store (for testing) or create default JsonSelectorStore.
    this.store = store ?? new JsonSelectorStore();
  }

  // ─── MAIN HEALING METHOD ──────────────────────────────────────────────

  /**
   * Attempt to heal a broken selector using the 3-layer chain.
   *
   * Called by HealingInterceptor when a Playwright action fails.
   *
   * @param failedSelector  The CSS selector that could not find an element
   * @param errorMessage    The Playwright error message
   * @returns               HealingResult — contains the healed selector if successful
   */
  async heal(
    failedSelector: string,
    errorMessage:   string
  ): Promise<HealingResult> {

    if (!healingConfig.enabled) {
      logger.warn('Self-healing is disabled in config. Skipping.');
      return this.buildResult(false, null, null, [], 0, 0,
        // Minimal context when healing is disabled
        { originalSelector: failedSelector, pageURL: this.page.url(),
          pageTitle: '', errorMessage, screenshotBase64: '',
          prunedHTML: '', surroundingHTML: '',
          fallbackCandidates: [], capturedAt: new Date().toISOString() }
      );
    }

    const startMs          = Date.now();
    const layersAttempted: HealedBy[] = [];
    let   groqTokensUsed   = 0;

    logger.info(`\n🩹 SELF-HEALING TRIGGERED`);
    logger.info(`   Broken selector : "${failedSelector}"`);
    logger.info(`   Page            : ${this.page.url()}`);
    logger.info(`   Error           : ${errorMessage.slice(0, 120)}`);

    // ── LAYER 1: Check stored healed selectors ──────────────────────────
    layersAttempted.push('stored');

    const stored = this.store.get(failedSelector, this.page.url());

    if (stored && stored.successRate >= MIN_STORED_SUCCESS_RATE) {
      const isStillValid = await this.analyzer.validateSelectorActionable(
        stored.healedSelector
      );

      if (isStillValid) {
        logger.info(`✅ LAYER 1 HEALED: Using stored selector "${stored.healedSelector}"`);
        this.store.recordUsage(failedSelector, this.page.url(), true);

        // Capture minimal context for the result (no full DOM capture needed)
        const minimalContext = await this.captureMinimalContext(failedSelector, errorMessage);
        return this.buildResult(
          true, stored.healedSelector, 'stored',
          layersAttempted, Date.now() - startMs, 0, minimalContext
        );
      } else {
        // Stored selector no longer works — record failure, fall through to Layer 2
        logger.warn(`Stored selector "${stored.healedSelector}" no longer works. Proceeding to Layer 2.`);
        this.store.recordUsage(failedSelector, this.page.url(), false);
      }
    }

    // ── CAPTURE FULL FAILURE CONTEXT (needed for Layers 2 + 3) ──────────
    // We do this ONCE here, not per-layer, to avoid multiple DOM snapshots.
    const context = await this.analyzer.captureFailureContext(failedSelector, errorMessage);

    // ── LAYER 2: Auto-generated fallback chain ──────────────────────────
    layersAttempted.push('fallback-chain');
    logger.info(`\n🔍 LAYER 2: Trying ${context.fallbackCandidates.length} auto-generated candidates...`);

    for (const candidate of context.fallbackCandidates) {
      logger.info(`   Testing [${candidate.strategy}]: "${candidate.selector}"`);

      const isValid = await this.tryWithRetry(candidate.selector);

      if (isValid) {
        logger.info(`✅ LAYER 2 HEALED: "${candidate.selector}" via ${candidate.strategy}`);

        // Save to store so Layer 1 catches it next time (zero cost)
        this.store.save({
          originalSelector: failedSelector,
          healedSelector:   candidate.selector,
          pageURLPattern:   this.page.url(),
          healedBy:         'fallback-chain',
          confidence:       candidate.confidence,
        });

        return this.buildResult(
          true, candidate.selector, 'fallback-chain',
          layersAttempted, Date.now() - startMs, 0, context
        );
      }
    }

    logger.warn(`Layer 2 exhausted. All ${context.fallbackCandidates.length} candidates failed.`);

    // ── LAYER 3: Groq AI suggestion ─────────────────────────────────────
    layersAttempted.push('groq-ai');
    logger.info(`\n🤖 LAYER 3: Calling Groq AI for selector healing...`);

    try {
      const healingResponse = await this.healer.suggestHealingSelectors(context);
      groqTokensUsed = healingResponse.tokenCost;

      // Try each AI-suggested candidate in rank order
      for (const candidate of healingResponse.candidates) {
        logger.info(
          `   Testing AI[${candidate.rank}] [${candidate.strategy}]: ` +
          `"${candidate.selector}" (${(candidate.confidence * 100).toFixed(0)}% confidence)`
        );

        const isValid = await this.tryWithRetry(candidate.selector);

        if (isValid) {
          logger.info(
            `✅ LAYER 3 HEALED by Groq AI: "${candidate.selector}"\n` +
            `   Reasoning: ${candidate.reasoning}`
          );

          // Save to store — next time Layer 1 catches it for free
          this.store.save({
            originalSelector: failedSelector,
            healedSelector:   candidate.selector,
            pageURLPattern:   this.page.url(),
            healedBy:         'groq-ai',
            confidence:       candidate.confidence,
          });

          return this.buildResult(
            true, candidate.selector, 'groq-ai',
            layersAttempted, Date.now() - startMs, groqTokensUsed, context
          );
        }
      }

      logger.error(
        `❌ ALL 3 LAYERS FAILED for "${failedSelector}".\n` +
        `   Groq analysis: ${healingResponse.explanation}`
      );

    } catch (groqError) {
      logger.error(`Layer 3 (Groq) threw an error: ${String(groqError)}`);
      logger.warn(`Healing failed. The test will fail with the original error.`);
    }

    // ── ALL LAYERS FAILED ────────────────────────────────────────────────
    return this.buildResult(
      false, null, null,
      layersAttempted, Date.now() - startMs, groqTokensUsed, context
    );
  }

  // ─── HELPERS ─────────────────────────────────────────────────────────

  /**
   * Try a candidate selector with N retries (from config).
   * Retries handle intermittent timing issues with the candidate.
   */
  private async tryWithRetry(selector: string): Promise<boolean> {
    const maxAttempts = healingConfig.retryAttempts;
    const delayMs     = healingConfig.retryDelayMs;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const isValid = await this.analyzer.validateSelectorActionable(selector, 2000);

      if (isValid) return true;

      if (attempt < maxAttempts) {
        await this.sleep(delayMs);
      }
    }

    return false;
  }

  private async captureMinimalContext(
    selector:     string,
    errorMessage: string
  ): Promise<FailureContext> {
    return {
      originalSelector:   selector,
      pageURL:            this.page.url(),
      pageTitle:          await this.page.title().catch(() => ''),
      errorMessage:       errorMessage,
      screenshotBase64:   '',
      prunedHTML:         '',
      surroundingHTML:    '',
      fallbackCandidates: [],
      capturedAt:         new Date().toISOString(),
    };
  }

  private buildResult(
    healed:          boolean,
    healedSelector:  string | null,
    healedBy:        HealedBy | null,
    layersAttempted: HealedBy[],
    totalTimeMs:     number,
    groqTokensUsed:  number,
    context:         FailureContext
  ): HealingResult {
    const emoji = healed ? '✅' : '❌';
    logger.info(
      `\n${emoji} HEALING COMPLETE in ${totalTimeMs}ms | ` +
      `Layers tried: ${layersAttempted.join(' → ')} | ` +
      `Healed by: ${healedBy ?? 'none'} | ` +
      `Groq tokens: ${groqTokensUsed} | ` +
      `Result: ${healedSelector ?? 'FAILED'}\n`
    );

    return {
      healed, healedSelector, healedBy,
      layersAttempted, context, totalTimeMs, groqTokensUsed,
    };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
