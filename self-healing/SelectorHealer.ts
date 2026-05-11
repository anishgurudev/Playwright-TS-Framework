/**
 * ============================================================
 * FILE: self-healing/SelectorHealer.ts
 * ============================================================
 * PURPOSE:
 *   Layer 3 of the healing chain — called ONLY when:
 *   - Layer 1 (stored healed selectors) found nothing, AND
 *   - Layer 2 (auto-generated fallback candidates) all failed
 *
 *   Sends the failure context to Groq API and asks it to suggest
 *   alternative selectors ranked by reliability.
 *
 * YOUR STATED CONSTRAINT:
 *   "Groq API called only on failure (not every run) to keep costs low"
 *
 *   This class is the ONLY place in the entire framework that calls
 *   getGroqClient(). It is never imported by tests or page objects.
 *   Groq is called at most ONCE per failing selector per test run.
 *
 * WHAT IT SENDS TO GROQ:
 *   - The broken selector
 *   - The current page URL and title
 *   - The pruned page HTML (so Groq can find the element)
 *   - The surrounding DOM context (narrower, more relevant)
 *   - The Playwright error message
 *
 * WHAT IT GETS BACK:
 *   - An ordered list of 3–5 alternative selectors
 *   - Confidence score for each
 *   - Reasoning for each suggestion
 * ============================================================
 */

import { getGroqClient } from '../ai-agent/GroqClient';
import { Logger }        from '../utils/Logger';
import { aiConfig, healingConfig } from '../config/env';
import { type FailureContext }     from './DOMAnalyzer';

const logger = new Logger('SelectorHealer');

// ─── TYPES ────────────────────────────────────────────────────────────────

/** One selector suggestion from Groq */
export interface HealingCandidate {
  selector:   string;     // The suggested selector
  strategy:   string;     // e.g. "data-testid", "aria-role", "css-attribute"
  confidence: number;     // 0.0–1.0
  reasoning:  string;     // Why Groq thinks this will work
  rank:        number;    // 1 = best, 2 = second best, etc.
}

/** The full response from the healing AI call */
export interface HealingResponse {
  candidates:    HealingCandidate[];
  explanation:   string;   // Overall analysis from Groq
  tokenCost:     number;   // Total tokens used (for cost tracking)
  latencyMs:     number;   // How long the Groq call took
}

// ─── SYSTEM PROMPT ────────────────────────────────────────────────────────
// Carefully engineered to produce structured, reliable JSON output.
// Note the explicit instruction about selector quality ranking — this
// aligns Groq's output with Playwright's best-practice selector hierarchy.

const HEALING_SYSTEM_PROMPT = `
You are an expert Playwright automation engineer specialising in self-healing test selectors.

A test has failed because a CSS selector no longer matches any element in the DOM.
Your job is to analyse the page HTML and suggest alternative selectors that WILL work.

SELECTOR QUALITY RANKING (suggest in this priority order):
1. [data-testid="..."]         — Most stable. Test-specific attribute. Survives redesigns.
2. [aria-label="..."]          — Semantic. Also tests accessibility.
3. role="..." + accessible name — e.g. button[name="Add to Cart"]
4. [placeholder="..."]         — For input fields only.
5. [id="..."]                  — IDs are stable if not dynamically generated.
6. [name="..."]                — For form inputs.
7. CSS class (stable classes)  — Only if class name is semantic, not auto-generated.
8. :text("...")                 — Playwright text selector. Fragile to copy changes.
9. XPath                        — Last resort. Only if nothing else works.

RULES:
- Suggest selectors that exist in the provided HTML
- NEVER suggest selectors based on auto-generated class names (e.g. "sc-abc123", "css-1x2y3z")
- NEVER suggest overly broad selectors like "div" or "span"
- Each selector must uniquely identify one element (or the first of a meaningful group)
- If the element appears to have been REMOVED from the page, say so in your explanation

OUTPUT FORMAT — respond ONLY with this JSON, no markdown, no explanation outside JSON:
{
  "explanation": "string — your overall analysis of why the selector broke and what you found",
  "candidates": [
    {
      "rank": 1,
      "selector": "the CSS selector string",
      "strategy": "data-testid | aria-label | aria-role | placeholder | id | name | css-class | text | xpath",
      "confidence": 0.0 to 1.0,
      "reasoning": "why you think this selector will work"
    }
  ]
}
`.trim();

// ─── SELECTOR HEALER CLASS ────────────────────────────────────────────────

export class SelectorHealer {

  /**
   * Ask Groq to suggest healing selectors for a broken locator.
   *
   * Called ONLY from HealingEngine after all fallback candidates have failed.
   * This is the most expensive step — one Groq API call per healed selector.
   *
   * @param context  The failure context captured by DOMAnalyzer
   * @returns        HealingResponse with ranked alternative selectors
   */
  async suggestHealingSelectors(context: FailureContext): Promise<HealingResponse> {
    logger.info(
      `Calling Groq AI to heal selector: "${context.originalSelector}" ` +
      `on page: ${context.pageURL}`
    );

    // Validate API key before attempting the call.
    if (!aiConfig.apiKey) {
      throw new Error(
        'SelectorHealer: GROQ_API_KEY is not set. ' +
        'Cannot perform AI-assisted healing. ' +
        'Set the key in your .env file to enable this feature.'
      );
    }

    const client     = getGroqClient();
    const userPrompt = this.buildHealingPrompt(context);

    // ── Groq API call ────────────────────────────────────────────────────
    // This is the ONLY place in the framework that calls Groq at runtime.
    // It is triggered at most once per failing selector per test run.

    interface GroqHealingPayload {
      explanation: string;
      candidates: Array<{
        rank:       number;
        selector:   string;
        strategy:   string;
        confidence: number;
        reasoning:  string;
      }>;
    }

    const response = await client.chat<GroqHealingPayload>([
      { role: 'system', content: HEALING_SYSTEM_PROMPT },
      { role: 'user',   content: userPrompt },
    ], {
      temperature: 0.1,    // Near-deterministic — we want reliable selectors, not creative ones
      maxTokens:   1500,   // Selectors are short — 1500 tokens is plenty
    });

    const payload = response.data;

    // Validate and normalise the candidates.
    const candidates: HealingCandidate[] = (payload.candidates ?? [])
      .slice(0, healingConfig.maxCandidates)  // Cap at configured max
      .map((c, idx) => ({
        selector:   c.selector?.trim()   ?? '',
        strategy:   c.strategy?.trim()   ?? 'unknown',
        confidence: typeof c.confidence === 'number'
          ? Math.min(1.0, Math.max(0.0, c.confidence))
          : 0.5,
        reasoning:  c.reasoning?.trim()  ?? '',
        rank:       c.rank ?? (idx + 1),
      }))
      .filter(c => c.selector.length > 0);  // Remove empty selectors

    if (candidates.length === 0) {
      throw new Error(
        `SelectorHealer: Groq returned no valid candidates for "${context.originalSelector}". ` +
        `Analysis: ${payload.explanation}`
      );
    }

    logger.info(
      `✓ Groq suggested ${candidates.length} healing candidates ` +
      `(${response.latencyMs}ms, ${response.totalTokens} tokens):\n` +
      candidates.map(c =>
        `   ${c.rank}. [${c.strategy}] "${c.selector}" (${(c.confidence * 100).toFixed(0)}% confidence)`
      ).join('\n')
    );

    return {
      candidates: candidates,
      explanation: payload.explanation ?? '',
      tokenCost:   response.totalTokens,
      latencyMs:   response.latencyMs,
    };
  }

  // ─── PROMPT BUILDER ───────────────────────────────────────────────────

  /**
   * Build the user message sent to Groq.
   *
   * We include:
   *   1. The failing selector and error
   *   2. Page context (URL, title)
   *   3. Surrounding HTML first — most relevant, smallest
   *   4. Full pruned HTML — larger context if surrounding wasn't enough
   *
   * ORDER MATTERS: Groq pays most attention to content near the end of
   * the prompt. So we put the HTML last, making it most salient.
   */
  private buildHealingPrompt(context: FailureContext): string {
    return [
      '## Failing Selector',
      `Selector: ${context.originalSelector}`,
      `Error: ${context.errorMessage}`,
      '',
      '## Page Context',
      `URL:   ${context.pageURL}`,
      `Title: ${context.pageTitle}`,
      `Time:  ${context.capturedAt}`,
      '',
      '## Surrounding DOM Context',
      '(The area of the page where the element should be)',
      '```html',
      context.surroundingHTML || '<!-- Not available -->',
      '```',
      '',
      '## Full Page HTML (pruned)',
      '(Full page for broader context — scripts, styles removed)',
      '```html',
      context.prunedHTML || '<!-- Not available -->',
      '```',
      '',
      'Based on the HTML above, suggest the best alternative selectors.',
      'Remember: prefer data-testid > aria > CSS > text > XPath.',
    ].join('\n');
  }
}
