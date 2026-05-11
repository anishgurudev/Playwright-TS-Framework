/**
 * ============================================================
 * FILE: ai-agent/TestPrioritizer.ts
 * ============================================================
 * PURPOSE:
 *   Scores each generated test case by risk + impact and sorts
 *   them into the optimal execution order.
 *
 * WHY PRIORITIZATION MATTERS:
 *   In a CI pipeline with a 10-minute budget, you want the most
 *   important tests to run first. If the pipeline times out or
 *   an early test breaks, you've at least caught the critical issues.
 *
 * SCORING ALGORITHM:
 *   Final score = sum of weighted signals (0–100 scale):
 *
 *   Signal                          Weight   Max Score
 *   ──────────────────────────────  ──────   ─────────
 *   Priority field (critical→low)   35%      35
 *   Category (smoke→negative)       25%      25
 *   Assertion count (more = better) 20%      20
 *   Step complexity (moderate wins) 10%      10
 *   Keyword risk signals            10%      10
 *   ──────────────────────────────           ─────────
 *   Total max                                100
 *
 * JAVA EQUIVALENT:
 *   Like TestNG's @Test(priority=1) but computed automatically
 *   from the test's content — not hardcoded by a human.
 * ============================================================
 */

import { GeneratedTestCase, GeneratedTestSuite } from './TestCaseGenerator';
import { Logger } from '../utils/Logger';

const logger = new Logger('TestPrioritizer');

// ─── TYPES ────────────────────────────────────────────────────────────────

export interface PrioritizedTestCase extends GeneratedTestCase {
  score:          number;         // 0–100, higher = run first
  scoreBreakdown: ScoreBreakdown; // Explains how score was calculated
  executionOrder: number;         // 1-based position in run order
}

interface ScoreBreakdown {
  priorityScore:   number;
  categoryScore:   number;
  assertionScore:  number;
  complexityScore: number;
  keywordScore:    number;
  total:           number;
}

export interface PrioritizedSuite {
  featureName:       string;
  testCases:         PrioritizedTestCase[];
  totalScore:        number;
  executionEstimate: string;   // e.g. "~4 minutes"
}

// ─── SCORING TABLES ───────────────────────────────────────────────────────

// Priority → score contribution (out of 35 max)
const PRIORITY_SCORES: Record<string, number> = {
  critical: 35,
  high:     25,
  medium:   15,
  low:       5,
};

// Category → score contribution (out of 25 max)
// Smoke tests run first — they're fast and catch show-stopping issues.
const CATEGORY_SCORES: Record<string, number> = {
  smoke:      25,
  e2e:        20,
  regression: 15,
  negative:   10,
};

// Keywords in test name/steps that increase risk score (out of 10 max)
// These represent areas of the app that are historically fragile or critical.
const RISK_KEYWORDS: Array<{ pattern: RegExp; score: number }> = [
  { pattern: /checkout|payment|order|purchase/i,  score: 10 },
  { pattern: /login|auth|session|token/i,          score:  9 },
  { pattern: /cart|add.to.cart/i,                  score:  8 },
  { pattern: /search|filter|sort/i,                score:  6 },
  { pattern: /navigation|url|redirect/i,            score:  5 },
  { pattern: /image|load|render/i,                  score:  4 },
  { pattern: /footer|banner|popup/i,               score:  2 },
];

// ─── TEST PRIORITIZER CLASS ───────────────────────────────────────────────

export class TestPrioritizer {

  /**
   * Score and sort all test cases in a suite by risk + impact.
   *
   * @param suite  ValidatedTestSuite from TestValidator
   * @returns      PrioritizedSuite with tests sorted highest-score-first
   */
  prioritize(suite: GeneratedTestSuite): PrioritizedSuite {
    logger.info(`Prioritizing ${suite.testCases.length} tests for "${suite.featureName}"...`);

    const scored = suite.testCases
      .map(tc => this.scoreTestCase(tc))
      .sort((a, b) => b.score - a.score)  // Descending: highest score = first
      .map((tc, index) => ({ ...tc, executionOrder: index + 1 }));

    const totalScore = scored.reduce((sum, tc) => sum + tc.score, 0);

    // Rough estimate: average Playwright test takes ~30 seconds
    const estimatedSeconds = scored.length * 30;
    const executionEstimate = estimatedSeconds < 60
      ? `~${estimatedSeconds} seconds`
      : `~${Math.ceil(estimatedSeconds / 60)} minutes`;

    this.logPrioritizationTable(scored);

    return {
      featureName:       suite.featureName,
      testCases:         scored,
      totalScore:        totalScore,
      executionEstimate: executionEstimate,
    };
  }

  // ─── SCORING ENGINE ───────────────────────────────────────────────────

  private scoreTestCase(tc: GeneratedTestCase): PrioritizedTestCase {
    const priorityScore  = this.scorePriority(tc);
    const categoryScore  = this.scoreCategory(tc);
    const assertionScore = this.scoreAssertions(tc);
    const complexityScore = this.scoreComplexity(tc);
    const keywordScore   = this.scoreKeywords(tc);

    const total = priorityScore + categoryScore + assertionScore + complexityScore + keywordScore;

    const breakdown: ScoreBreakdown = {
      priorityScore,
      categoryScore,
      assertionScore,
      complexityScore,
      keywordScore,
      total,
    };

    return {
      ...tc,
      score:          total,
      scoreBreakdown: breakdown,
      executionOrder: 0,  // Set after sorting
    };
  }

  /** Priority field score — max 35 */
  private scorePriority(tc: GeneratedTestCase): number {
    return PRIORITY_SCORES[tc.priority] ?? 5;
  }

  /** Category score — max 25 */
  private scoreCategory(tc: GeneratedTestCase): number {
    return CATEGORY_SCORES[tc.category] ?? 10;
  }

  /**
   * Assertion count score — max 20.
   * More assertions = more thorough = higher confidence.
   * Optimal is 3–5 assertions. More than 8 might mean the test is too large.
   */
  private scoreAssertions(tc: GeneratedTestCase): number {
    const count = tc.assertions.length;
    if (count === 0) return 0;
    if (count <= 2)  return 10;
    if (count <= 5)  return 20;   // Sweet spot
    if (count <= 8)  return 15;   // Getting large
    return 10;                    // Too many assertions in one test
  }

  /**
   * Step complexity score — max 10.
   * A test with 2–6 steps is ideal. Too few = not testing much.
   * Too many = probably doing too much in one test.
   */
  private scoreComplexity(tc: GeneratedTestCase): number {
    const count = tc.steps.length;
    if (count <= 1)  return 2;
    if (count <= 3)  return 7;
    if (count <= 6)  return 10;   // Sweet spot
    if (count <= 10) return 6;
    return 3;                     // Too complex — consider splitting
  }

  /**
   * Keyword risk score — max 10.
   * Tests covering checkout, login, cart get higher priority
   * because bugs there have the highest business impact.
   */
  private scoreKeywords(tc: GeneratedTestCase): number {
    const searchText = [tc.name, ...tc.steps, ...tc.assertions].join(' ');

    for (const { pattern, score } of RISK_KEYWORDS) {
      if (pattern.test(searchText)) return score;
    }
    return 1;  // Minimum score for any test that doesn't match risk keywords
  }

  // ─── LOGGING ─────────────────────────────────────────────────────────

  private logPrioritizationTable(tests: PrioritizedTestCase[]): void {
    logger.info('\n📊 Test Execution Order (highest priority first):');
    logger.info('─'.repeat(70));

    tests.forEach(tc => {
      const bar   = '█'.repeat(Math.round(tc.score / 5));
      const blank = '░'.repeat(20 - Math.round(tc.score / 5));
      logger.info(
        `  ${String(tc.executionOrder).padStart(2)}. [${bar}${blank}] ` +
        `Score: ${String(tc.score).padStart(3)} | ` +
        `${tc.priority.toUpperCase().padEnd(8)} | ` +
        `${tc.category.padEnd(10)} | ` +
        tc.name
      );
    });

    logger.info('─'.repeat(70));
  }
}
