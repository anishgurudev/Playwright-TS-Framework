/**
 * ============================================================
 * FILE: self-healing/DOMAnalyzer.ts
 * ============================================================
 * PURPOSE:
 *   When a locator fails, DOMAnalyzer captures everything we need
 *   to understand WHY it failed and build an alternative selector.
 *
 * IT COLLECTS:
 *   1. Full page HTML (for AI to scan for the element)
 *   2. A pruned HTML snapshot (cheaper to send to Groq — avoids token limits)
 *   3. Screenshot (attached to Playwright report for human review)
 *   4. Surrounding context — nearby elements to narrow the search area
 *   5. Auto-generated fallback candidates — cheap alternatives to try
 *      BEFORE calling Groq (your multi-selector fallback chain strategy)
 *
 * JAVA EQUIVALENT:
 *   Like a custom TestNG listener that captures driver.getPageSource()
 *   and screenshots on failure — but structured for AI consumption.
 * ============================================================
 */

import { type Page, type Locator } from '@playwright/test';
import { Logger } from '../utils/Logger';

const logger = new Logger('DOMAnalyzer');

// ─── TYPES ────────────────────────────────────────────────────────────────

/** Everything we know about a failure — fed to SelectorHealer */
export interface FailureContext {
  originalSelector:     string;       // The selector that broke
  pageURL:              string;       // URL where it broke
  pageTitle:            string;       // Page title at time of failure
  errorMessage:         string;       // Playwright's error text
  screenshotBase64:     string;       // For attaching to report
  prunedHTML:           string;       // Trimmed DOM for AI (avoids token limit)
  surroundingHTML:      string;       // Nearby DOM context around expected element area
  fallbackCandidates:   FallbackCandidate[];  // Auto-generated alternatives to try first
  capturedAt:           string;       // ISO timestamp
}

/** An auto-generated selector candidate to try in the fallback chain */
export interface FallbackCandidate {
  selector:   string;
  strategy:   string;   // e.g. "data-testid", "aria-label", "text-content"
  confidence: number;   // 0.0–1.0 — estimated likelihood of matching
}

// ─── DOM ANALYZER CLASS ───────────────────────────────────────────────────

export class DOMAnalyzer {

  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Capture full failure context when a locator action fails.
   *
   * @param failedSelector  The CSS/XPath selector that couldn't find an element
   * @param errorMessage    The error message from Playwright
   * @returns               FailureContext with all captured data
   */
  async captureFailureContext(
    failedSelector: string,
    errorMessage:   string
  ): Promise<FailureContext> {

    logger.info(`Capturing failure context for: "${failedSelector}"`);

    // Run all captures in parallel for speed — they don't depend on each other.
    const [
      pageURL,
      pageTitle,
      screenshotBase64,
      fullHTML,
    ] = await Promise.all([
      this.getPageURL(),
      this.getPageTitle(),
      this.captureScreenshot(),
      this.getFullHTML(),
    ]);

    // These are computed from fullHTML — must run after.
    const prunedHTML     = this.pruneHTML(fullHTML);
    const surroundingHTML = await this.getSurroundingContext(failedSelector, fullHTML);
    const fallbackCandidates = await this.generateFallbackCandidates(
      failedSelector,
      fullHTML
    );

    const context: FailureContext = {
      originalSelector:   failedSelector,
      pageURL:            pageURL,
      pageTitle:          pageTitle,
      errorMessage:       errorMessage,
      screenshotBase64:   screenshotBase64,
      prunedHTML:         prunedHTML,
      surroundingHTML:    surroundingHTML,
      fallbackCandidates: fallbackCandidates,
      capturedAt:         new Date().toISOString(),
    };

    logger.info(
      `✓ Context captured: ${fallbackCandidates.length} auto-candidates, ` +
      `HTML size: ${Math.round(prunedHTML.length / 1024)}KB`
    );

    return context;
  }

  // ─── CAPTURE HELPERS ──────────────────────────────────────────────────

  private async getPageURL(): Promise<string> {
    try { return this.page.url(); } catch { return 'unknown'; }
  }

  private async getPageTitle(): Promise<string> {
    try { return await this.page.title(); } catch { return 'unknown'; }
  }

  private async captureScreenshot(): Promise<string> {
    try {
      const buffer = await this.page.screenshot({
        type:     'png',
        fullPage: false,  // Viewport only — full page screenshots are huge
      });
      return buffer.toString('base64');
    } catch (e) {
      logger.warn(`Screenshot capture failed: ${String(e)}`);
      return '';
    }
  }

  private async getFullHTML(): Promise<string> {
    try {
      return await this.page.content();
    } catch (e) {
      logger.warn(`HTML capture failed: ${String(e)}`);
      return '';
    }
  }

  // ─── HTML PRUNING ─────────────────────────────────────────────────────

  /**
   * Reduce full page HTML to a smaller, AI-friendly version.
   *
   * WHY PRUNE?
   *   Full HTML of a modern e-commerce page can be 500KB+.
   *   Groq's llama3-70b has an 8K token limit (~32KB of text).
   *   Sending the full HTML would exceed the limit and cost more.
   *
   * PRUNING STRATEGY:
   *   1. Remove <script>, <style>, <svg> blocks (not useful for selector matching)
   *   2. Remove HTML comments
   *   3. Collapse consecutive whitespace
   *   4. Truncate to 30KB max (leaves room for the prompt itself)
   */
  private pruneHTML(html: string): string {
    let pruned = html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '<svg>...</svg>')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    // Truncate to 30KB if still too large
    const MAX_BYTES = 30_000;
    if (pruned.length > MAX_BYTES) {
      pruned = pruned.slice(0, MAX_BYTES) + '\n... [HTML truncated for token limit]';
    }

    return pruned;
  }

  /**
   * Extract the HTML region closest to where the broken element should be.
   *
   * Strategy: try to find any element that partially matches the failing
   * selector's text or attribute, and return its parent's outerHTML.
   * This gives the AI a narrower, more relevant view of the DOM.
   */
  private async getSurroundingContext(
    failedSelector: string,
    _fullHTML:      string
  ): Promise<string> {
    try {
      // Try to get something near the failing area by using Playwright to
      // query the DOM for elements that might be related.
      const surrounding = await this.page.evaluate((selector: string) => {
        // Try the selector as-is — might partially match
        const el = document.querySelector(selector);
        if (el?.parentElement) {
          return el.parentElement.outerHTML.slice(0, 5000);
        }

        // Try a fuzzy match — find elements with class/id containing keywords
        // from the selector (e.g. ".add-to-cart" → look for elements with "cart")
        const keywords = selector
          .replace(/[.#\[\]>+~='"]/g, ' ')
          .split(/\s+/)
          .filter(k => k.length > 3);

        for (const keyword of keywords) {
          const fuzzy = document.querySelector(`[class*="${keyword}"], [id*="${keyword}"]`);
          if (fuzzy?.parentElement) {
            return fuzzy.parentElement.outerHTML.slice(0, 5000);
          }
        }

        return '<!-- Could not determine surrounding context -->';
      }, failedSelector);

      return surrounding;

    } catch {
      return '<!-- Context capture failed -->';
    }
  }

  // ─── AUTO FALLBACK CANDIDATE GENERATION ──────────────────────────────

  /**
   * Auto-generate alternative selectors to try BEFORE calling Groq.
   * This is Layer 1 of the "Multi-selector fallback chain" strategy.
   *
   * For each broken selector, we generate candidates based on:
   *   1. The selector's own text (extract text, role, label hints)
   *   2. DOM inspection (find similar elements)
   *   3. Common selector patterns used in the framework
   *
   * Groq is only called if ALL of these candidates fail.
   */
  async generateFallbackCandidates(
    failedSelector: string,
    _html:          string
  ): Promise<FallbackCandidate[]> {

    const candidates: FallbackCandidate[] = [];

    try {
      // Inspect the DOM to extract all possible attributes from similar elements
      const domCandidates = await this.page.evaluate((selector: string) => {
        const results: Array<{
          selector: string;
          strategy: string;
          confidence: number;
        }> = [];

        // ── Helper: try to find element by common attribute patterns ─────────
        const trySelector = (sel: string, strategy: string, confidence: number) => {
          try {
            if (document.querySelector(sel)) {
              results.push({ selector: sel, strategy, confidence });
            }
          } catch { /* Invalid selector — skip */ }
        };

        // ── Extract keywords from the failing selector ────────────────────────
        // ".add-to-cart-button" → ["add", "cart", "button"]
        const keywords = selector
          .replace(/[.#\[\]>+~='"*]/g, ' ')
          .split(/[-_\s]+/)
          .map(k => k.trim())
          .filter(k => k.length > 2);

        // ── Strategy 1: data-testid with keyword ─────────────────────────────
        keywords.forEach(keyword => {
          trySelector(`[data-testid*="${keyword}"]`, 'data-testid', 0.90);
          trySelector(`[data-testid="${keyword}"]`,  'data-testid-exact', 0.95);
        });

        // ── Strategy 2: aria-label with keyword ──────────────────────────────
        keywords.forEach(keyword => {
          trySelector(`[aria-label*="${keyword}" i]`, 'aria-label', 0.85);
        });

        // ── Strategy 3: name attribute ────────────────────────────────────────
        keywords.forEach(keyword => {
          trySelector(`[name*="${keyword}"]`, 'name-attr', 0.80);
        });

        // ── Strategy 4: type + role combos ───────────────────────────────────
        if (selector.includes('button') || selector.includes('btn')) {
          trySelector('button[type="submit"]', 'submit-button', 0.70);
          trySelector('[role="button"]',       'role-button',   0.70);
        }
        if (selector.includes('input') || selector.includes('search')) {
          trySelector('input[type="search"]', 'search-input', 0.80);
          trySelector('input[type="text"]',   'text-input',   0.65);
        }
        if (selector.includes('link') || selector.includes('nav')) {
          trySelector('[role="link"]', 'role-link', 0.70);
        }

        // ── Strategy 5: partial class match ──────────────────────────────────
        keywords.forEach(keyword => {
          trySelector(`[class*="${keyword}"]`, 'partial-class', 0.60);
        });

        return results;
      }, failedSelector);

      candidates.push(...domCandidates);

    } catch (e) {
      logger.warn(`DOM candidate generation failed: ${String(e)}`);
    }

    // Sort by confidence descending — highest confidence tried first.
    candidates.sort((a, b) => b.confidence - a.confidence);

    // Cap at maxCandidates to avoid overwhelming the retry loop.
    const maxCandidates = 8;
    const result = candidates.slice(0, maxCandidates);

    logger.info(
      `Generated ${result.length} fallback candidates for "${failedSelector}": ` +
      result.map(c => `${c.strategy}(${(c.confidence * 100).toFixed(0)}%)`).join(', ')
    );

    return result;
  }

  /**
   * Check if a given selector currently matches any element on the page.
   * Used by HealingEngine to validate candidate selectors.
   *
   * @param selector    CSS selector to test
   * @param locator     Optional: existing Locator for faster validation
   * @returns           true if selector matches at least one element
   */
  async validateSelector(selector: string): Promise<boolean> {
    try {
      const count = await this.page.locator(selector).count();
      return count > 0;
    } catch {
      return false;  // Invalid selector syntax → doesn't match
    }
  }

  /**
   * Validate that a healed selector not only MATCHES but is also ACTIONABLE
   * (visible, enabled, not covered).
   *
   * @param selector  CSS selector to validate
   * @param timeoutMs How long to wait for the element to be ready
   */
  async validateSelectorActionable(
    selector:  string,
    timeoutMs: number = 3000
  ): Promise<boolean> {
    try {
      const locator = this.page.locator(selector);

      // Check count first — fastest check
      const count = await locator.count();
      if (count === 0) return false;

      // Check visibility — element must be visible, not just present
      await locator.first().waitFor({ state: 'visible', timeout: timeoutMs });
      return true;

    } catch {
      return false;
    }
  }
}
