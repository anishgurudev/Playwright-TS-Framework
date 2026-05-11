/**
 * ============================================================
 * FILE: ai-agent/AutomationMapper.ts
 * ============================================================
 * PURPOSE:
 *   Bridges the gap between AI-generated test steps (plain English)
 *   and actual executable Playwright actions.
 *
 * THE PROBLEM IT SOLVES:
 *   When the AI writes "click the Add to Cart button", it doesn't know
 *   what your locator is called or which page object method handles it.
 *   AutomationMapper resolves abstract intent → concrete framework calls.
 *
 * TWO MAPPING STRATEGIES:
 *
 *   Strategy A — Rule-Based (fast, free, no API call):
 *     Pattern-match the step text against a lookup table of known actions.
 *     "search for {keyword}" → "await homePage.search('{keyword}')"
 *     Handles ~80% of common e-commerce test steps with zero Groq cost.
 *
 *   Strategy B — AI-Assisted (when rule-based can't match):
 *     Send the unmapped step to Groq with the page object API as context.
 *     Groq suggests the correct method call.
 *     Used for unusual or complex steps only.
 *
 * COST NOTE (your stated constraint):
 *   Strategy A is always tried first. Groq only called for truly unknown steps.
 *   In practice ~80% of steps resolve via rules → low API cost.
 * ============================================================
 */

import { getGroqClient } from './GroqClient';
import { Logger }        from '../utils/Logger';

const logger = new Logger('AutomationMapper');

// ─── TYPES ────────────────────────────────────────────────────────────────

export interface MappedStep {
  originalStep:    string;   // "search for plates"
  mappedCode:      string;   // "await homePage.search('plates')"
  confidence:      number;   // 0.0–1.0 — how confident we are in the mapping
  mappedBy:        'rule' | 'ai';  // which strategy resolved it
  fixture:         string;   // Which fixture is used: homePage / searchPage / etc.
}

export interface MappingResult {
  steps:             MappedStep[];
  unmappedSteps:     string[];    // Steps we couldn't resolve even with AI
  aiCallsUsed:       number;      // How many times Groq was called
  totalSteps:        number;
}

// ─── RULE-BASED MAPPING TABLE ─────────────────────────────────────────────
// Format: { pattern, template, fixture }
// Pattern: regex that matches the plain-English step
// Template: the TypeScript code to generate. {1}, {2} etc. = capture groups.
// Fixture: which page object handles this action.

interface StepRule {
  pattern:  RegExp;
  template: string;   // {1}, {2} = regex capture groups
  fixture:  string;
}

const STEP_RULES: StepRule[] = [
  // ── Navigation ──────────────────────────────────────────────────────────
  {
    pattern:  /^(?:navigate|go)\s+to\s+(?:the\s+)?home\s*page?$/i,
    template: `await homePage.open();`,
    fixture:  'homePage',
  },
  {
    pattern:  /^(?:navigate|go)\s+to\s+"?([^"]+)"?$/i,
    template: `await homePage.navigate('{1}');`,
    fixture:  'homePage',
  },

  // ── Search ───────────────────────────────────────────────────────────────
  {
    pattern:  /^search\s+for\s+"?([^"]+)"?$/i,
    template: `await homePage.search('{1}');`,
    fixture:  'homePage',
  },
  {
    pattern:  /^(?:enter|type)\s+"?([^"]+)"?\s+(?:in|into)\s+(?:the\s+)?search/i,
    template: `await homePage.search('{1}');`,
    fixture:  'homePage',
  },
  {
    pattern:  /^wait\s+for\s+(?:search\s+)?results?\s+to\s+(?:load|appear)$/i,
    template: `await searchPage.waitForResultsToLoad();`,
    fixture:  'searchPage',
  },

  // ── Product Interaction ──────────────────────────────────────────────────
  {
    pattern:  /^click\s+(?:the\s+)?first\s+(?:product|result|item)$/i,
    template: `await searchPage.clickProductByIndex(1);`,
    fixture:  'searchPage',
  },
  {
    pattern:  /^click\s+(?:the\s+)?(\d+)(?:st|nd|rd|th)?\s+(?:product|result|item)$/i,
    template: `await searchPage.clickProductByIndex({1});`,
    fixture:  'searchPage',
  },
  {
    pattern:  /^click\s+(?:on\s+)?(?:the\s+)?product\s+"?([^"]+)"?$/i,
    template: `await searchPage.clickProductByName('{1}');`,
    fixture:  'searchPage',
  },

  // ── Cart ─────────────────────────────────────────────────────────────────
  {
    pattern:  /^(?:click\s+)?add\s+to\s+cart$/i,
    template: `await productPage.clickAddToCart();`,
    fixture:  'productPage',
  },
  {
    pattern:  /^add\s+(\d+)\s+(?:items?\s+)?to\s+(?:the\s+)?cart$/i,
    template: `await productPage.setQuantity({1});\nawait productPage.clickAddToCart();`,
    fixture:  'productPage',
  },
  {
    pattern:  /^(?:open|click)\s+(?:the\s+)?cart$/i,
    template: `await homePage.openCart();`,
    fixture:  'homePage',
  },
  {
    pattern:  /^(?:get|check)\s+(?:the\s+)?cart\s+(?:item\s+)?count$/i,
    template: `const cartCount = await homePage.getCartItemCount();`,
    fixture:  'homePage',
  },

  // ── Sort & Filter ─────────────────────────────────────────────────────────
  {
    pattern:  /^sort\s+(?:by\s+)?(?:price\s+)?(?:low\s+to\s+high|ascending|asc)$/i,
    template: `await searchPage.sortBy('price-asc');`,
    fixture:  'searchPage',
  },
  {
    pattern:  /^sort\s+(?:by\s+)?(?:price\s+)?(?:high\s+to\s+low|descending|desc)$/i,
    template: `await searchPage.sortBy('price-desc');`,
    fixture:  'searchPage',
  },
  {
    pattern:  /^sort\s+by\s+"?([^"]+)"?$/i,
    template: `await searchPage.sortBy('{1}' as Parameters<typeof searchPage.sortBy>[0]);`,
    fixture:  'searchPage',
  },

  // ── Page navigation ───────────────────────────────────────────────────────
  {
    pattern:  /^go\s+to\s+(?:the\s+)?next\s+page$/i,
    template: `await searchPage.goToNextPage();`,
    fixture:  'searchPage',
  },
  {
    pattern:  /^(?:scroll|go)\s+to\s+(?:the\s+)?(?:page\s+)?footer$/i,
    template: `await homePage.scrollToFooter();`,
    fixture:  'homePage',
  },
  {
    pattern:  /^(?:click|press)\s+(?:the\s+)?(?:back\s+button|go\s+back|browser\s+back)$/i,
    template: `await homePage.goBack();`,
    fixture:  'homePage',
  },

  // ── Verification steps (these map to variable assignments for assertions) ──
  {
    pattern:  /^(?:get|read|check)\s+(?:the\s+)?(?:page\s+)?title$/i,
    template: `const pageTitle = await homePage.getTitle();`,
    fixture:  'homePage',
  },
  {
    pattern:  /^(?:get|count)\s+(?:the\s+)?(?:number|count)\s+of\s+results?$/i,
    template: `const resultCount = await searchPage.getResultCount();`,
    fixture:  'searchPage',
  },
  {
    pattern:  /^(?:get|read)\s+(?:the\s+)?product\s+(?:name|title)$/i,
    template: `const productTitle = await productPage.getProductTitle();`,
    fixture:  'productPage',
  },
  {
    pattern:  /^(?:get|read)\s+(?:the\s+)?(?:product\s+)?price$/i,
    template: `const price = await productPage.getPrice();`,
    fixture:  'productPage',
  },
  {
    pattern:  /^(?:wait|pause)\s+for\s+(?:the\s+)?page\s+to\s+(?:load|be\s+ready)$/i,
    template: `await homePage.waitForPageLoad();`,
    fixture:  'homePage',
  },
];

// ─── AUTOMATION MAPPER CLASS ──────────────────────────────────────────────

export class AutomationMapper {

  /**
   * Map an array of plain-English steps to TypeScript Playwright code.
   *
   * @param steps  Plain-English steps from GeneratedTestCase.steps
   * @returns      MappingResult with code for each step
   */
  async mapSteps(steps: string[]): Promise<MappingResult> {
    logger.info(`Mapping ${steps.length} steps to Playwright actions...`);

    const mapped:    MappedStep[] = [];
    const unmapped:  string[]     = [];
    let aiCallsUsed = 0;

    for (const step of steps) {
      // Strategy A: Rule-based — fast, free, always tried first.
      const ruleResult = this.tryRuleBasedMapping(step);

      if (ruleResult) {
        mapped.push(ruleResult);
        continue;
      }

      // Strategy B: AI-assisted — called only when rules fail.
      logger.info(`Rule-based mapping failed for: "${step}" — calling Groq AI...`);

      try {
        const aiResult = await this.tryAIMapping(step);
        aiCallsUsed++;

        if (aiResult) {
          mapped.push(aiResult);
        } else {
          unmapped.push(step);
          logger.warn(`Could not map step even with AI: "${step}"`);
        }
      } catch (error) {
        logger.error(`AI mapping failed for step "${step}": ${String(error)}`);
        unmapped.push(step);
      }
    }

    logger.info(
      `Mapping complete: ${mapped.length}/${steps.length} steps mapped. ` +
      `Rules: ${mapped.filter(m => m.mappedBy === 'rule').length}, ` +
      `AI: ${aiCallsUsed}, ` +
      `Unmapped: ${unmapped.length}`
    );

    return {
      steps:         mapped,
      unmappedSteps: unmapped,
      aiCallsUsed,
      totalSteps:    steps.length,
    };
  }

  // ─── STRATEGY A: RULE-BASED MAPPING ─────────────────────────────────

  private tryRuleBasedMapping(step: string): MappedStep | null {
    for (const rule of STEP_RULES) {
      const match = step.match(rule.pattern);
      if (!match) continue;

      // Replace {1}, {2}, etc. with the captured groups from the regex.
      let code = rule.template;
      for (let i = 1; i < match.length; i++) {
        code = code.replace(new RegExp(`\\{${i}\\}`, 'g'), match[i] ?? '');
      }

      return {
        originalStep: step,
        mappedCode:   code,
        confidence:   0.95,  // High confidence — exact rule match
        mappedBy:     'rule',
        fixture:      rule.fixture,
      };
    }

    return null;  // No rule matched
  }

  // ─── STRATEGY B: AI-ASSISTED MAPPING ────────────────────────────────

  private async tryAIMapping(step: string): Promise<MappedStep | null> {
    const client = getGroqClient();

    const systemPrompt = `
You are a Playwright TypeScript expert. Map a plain-English test step to TypeScript code.

Available page object methods:
- homePage.open() — navigate to the site home page
- homePage.search(keyword: string) — search for a product
- homePage.getCartItemCount() — returns number
- homePage.openCart() — clicks the cart icon
- homePage.clickLogo() — goes back to home
- searchPage.waitForResultsToLoad() — waits for product list
- searchPage.getResultCount() — returns number of products shown
- searchPage.sortBy(option) — sort: 'price-asc' | 'price-desc' | 'newest'
- searchPage.clickProductByIndex(n) — click nth product (1-based)
- searchPage.clickProductByName(name) — click product by name
- productPage.getProductTitle() — returns string
- productPage.getPrice() — returns price string like "$12.99"
- productPage.clickAddToCart() — adds current product to cart
- productPage.setQuantity(n) — sets quantity before adding to cart
- productPage.isAddToCartEnabled() — returns boolean

Respond ONLY with a JSON object:
{
  "code": "the TypeScript code line(s)",
  "fixture": "which fixture is used: homePage | searchPage | productPage",
  "confidence": 0.0 to 1.0,
  "explanation": "brief reason"
}
    `.trim();

    interface AIMappingResponse {
      code:        string;
      fixture:     string;
      confidence:  number;
      explanation: string;
    }

    const response = await client.chat<AIMappingResponse>([
      { role: 'system', content: systemPrompt },
      { role: 'user',   content: `Map this step to TypeScript: "${step}"` },
    ], {
      temperature: 0.1,   // Very low — we want deterministic code output
      maxTokens:   200,   // Short response needed — just one code line
    });

    const result = response.data;

    if (!result.code || result.confidence < 0.5) {
      logger.warn(`AI mapping returned low confidence (${result.confidence}) for: "${step}"`);
      return null;
    }

    return {
      originalStep: step,
      mappedCode:   result.code,
      confidence:   result.confidence,
      mappedBy:     'ai',
      fixture:      result.fixture,
    };
  }
}
