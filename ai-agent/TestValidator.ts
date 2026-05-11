/**
 * ============================================================
 * FILE: ai-agent/TestValidator.ts
 * ============================================================
 * PURPOSE:
 *   Validates and deduplicates AI-generated test cases BEFORE
 *   they are written to disk.
 *
 * THE PROBLEM IT SOLVES:
 *   AI models occasionally generate:
 *   - Duplicate tests with slightly different names but same logic
 *   - Tests that reference fixtures or methods that don't exist
 *   - Tests with empty bodies or placeholder comments
 *   - Structurally invalid TypeScript (missing await, wrong syntax)
 *
 * STRATEGY — runs 4 validation passes in order:
 *   1. Structure check   → test has name, steps, assertions, code
 *   2. Deduplication     → remove tests with >80% similar name/steps
 *   3. Code sanity check → detect common AI mistakes in playwrightCode
 *   4. Fixture check     → only allowed fixture names are referenced
 *
 * NOTE: This is static analysis, not compilation.
 *   We cannot run tsc on individual code snippets easily.
 *   The goal is catching obvious AI mistakes, not 100% correctness.
 *   Generated tests must still be reviewed by a human before CI.
 * ============================================================
 */

import { GeneratedTestCase, GeneratedTestSuite } from './TestCaseGenerator';
import { Logger } from '../utils/Logger';

const logger = new Logger('TestValidator');

// ─── TYPES ────────────────────────────────────────────────────────────────

export interface ValidationResult {
  isValid:         boolean;
  originalCount:   number;
  validatedCount:  number;
  removedCount:    number;
  warnings:        ValidationWarning[];
  errors:          ValidationError[];
  validatedSuite:  GeneratedTestSuite;
}

interface ValidationWarning {
  testName: string;
  message:  string;
}

interface ValidationError {
  testName: string;
  message:  string;
  removed:  boolean;   // true = test was removed from suite, false = warning only
}

// ─── ALLOWED FIXTURES ─────────────────────────────────────────────────────
// These are the ONLY fixtures available in testFixture.ts.
// If AI generates a test referencing 'cartPage' it will fail at runtime —
// catch it here instead.
const ALLOWED_FIXTURES = ['homePage', 'searchPage', 'productPage', 'page'];

// ─── COMMON AI CODE MISTAKES ──────────────────────────────────────────────
// Patterns that indicate the AI wrote incorrect Playwright code.
const SUSPICIOUS_PATTERNS: Array<{ pattern: RegExp; message: string }> = [
  {
    pattern: /driver\./,
    message: 'Uses Selenium "driver" — should use Playwright page object methods',
  },
  {
    pattern: /\.findElement|\.findElements/,
    message: 'Uses Selenium findElement() — use page object methods instead',
  },
  {
    pattern: /Thread\.sleep|time\.sleep/,
    message: 'Uses sleep() — use waitUtils or Playwright auto-wait instead',
  },
  {
    pattern: /page\.locator\(|page\.click\(|page\.fill\(/,
    message: 'Uses raw page.locator/click/fill — use page object methods (homePage, searchPage, etc.)',
  },
  {
    pattern: /TODO|FIXME|placeholder|your_selector_here/i,
    message: 'Contains placeholder text — AI did not complete this test',
  },
  {
    pattern: /\/\/ \.{3}|\/\/ add.*here|\/\/ implement/i,
    message: 'Contains incomplete code comment — test body may be unfinished',
  },
];

// ─── TEST VALIDATOR CLASS ─────────────────────────────────────────────────

export class TestValidator {

  /**
   * Run all validation passes on a generated test suite.
   *
   * @param suite  The GeneratedTestSuite from TestCaseGenerator
   * @returns      ValidationResult with cleaned suite + all warnings/errors
   */
  validate(suite: GeneratedTestSuite): ValidationResult {
    logger.info(`Validating ${suite.testCases.length} generated tests for "${suite.featureName}"...`);

    const warnings: ValidationWarning[] = [];
    const errors:   ValidationError[]   = [];
    const originalCount = suite.testCases.length;

    // Pass 1: Structure check — each test must have required fields
    let cases = this.passStructureCheck(suite.testCases, errors);

    // Pass 2: Deduplication — remove near-identical tests
    cases = this.passDeduplicate(cases, warnings);

    // Pass 3: Code sanity — detect common AI coding mistakes
    cases = this.passCodeSanity(cases, warnings, errors);

    // Pass 4: Fixture check — only known fixtures referenced
    cases = this.passFixtureCheck(cases, warnings, errors);

    const validatedCount = cases.length;
    const removedCount   = originalCount - validatedCount;
    const isValid        = errors.filter(e => e.removed).length === 0 || validatedCount > 0;

    logger.info(
      `Validation complete: ${validatedCount}/${originalCount} tests passed. ` +
      `Removed: ${removedCount}, Warnings: ${warnings.length}, Errors: ${errors.length}`
    );

    if (warnings.length > 0) {
      warnings.forEach(w => logger.warn(`⚠️  [${w.testName}] ${w.message}`));
    }
    if (errors.length > 0) {
      errors.forEach(e => logger.error(`❌ [${e.testName}] ${e.message} (removed: ${e.removed})`));
    }

    return {
      isValid,
      originalCount,
      validatedCount,
      removedCount,
      warnings,
      errors,
      validatedSuite: { ...suite, testCases: cases },
    };
  }

  // ─── PASS 1: STRUCTURE CHECK ──────────────────────────────────────────

  private passStructureCheck(
    cases:  GeneratedTestCase[],
    errors: ValidationError[]
  ): GeneratedTestCase[] {

    return cases.filter(tc => {
      const issues: string[] = [];

      if (!tc.name || tc.name.trim().length === 0)
        issues.push('Missing test name');

      if (!tc.playwrightCode || tc.playwrightCode.trim().length < 20)
        issues.push('playwrightCode is empty or too short (< 20 chars)');

      if (!tc.steps || tc.steps.length === 0)
        issues.push('No steps defined');

      if (!tc.assertions || tc.assertions.length === 0)
        issues.push('No assertions defined');

      if (!['critical','high','medium','low'].includes(tc.priority))
        issues.push(`Invalid priority: "${tc.priority}"`);

      if (!['smoke','regression','e2e','negative'].includes(tc.category))
        issues.push(`Invalid category: "${tc.category}"`);

      if (issues.length > 0) {
        errors.push({
          testName: tc.name || '(unnamed)',
          message:  `Structure check failed: ${issues.join('; ')}`,
          removed:  true,
        });
        return false;  // Remove this test
      }
      return true;
    });
  }

  // ─── PASS 2: DEDUPLICATION ────────────────────────────────────────────

  /**
   * Remove tests that are suspiciously similar to an earlier test.
   * Uses a simple similarity score based on name + steps text.
   *
   * Similarity threshold: 0.8 (80% similar → considered duplicate).
   */
  private passDeduplicate(
    cases:    GeneratedTestCase[],
    warnings: ValidationWarning[]
  ): GeneratedTestCase[] {

    const unique: GeneratedTestCase[] = [];

    for (const candidate of cases) {
      const isDuplicate = unique.some(existing => {
        const similarity = this.similarityScore(
          [candidate.name, ...candidate.steps].join(' '),
          [existing.name,  ...existing.steps].join(' ')
        );
        return similarity >= 0.8;
      });

      if (isDuplicate) {
        warnings.push({
          testName: candidate.name,
          message:  'Removed as near-duplicate of an earlier test (similarity ≥ 80%)',
        });
      } else {
        unique.push(candidate);
      }
    }

    return unique;
  }

  /**
   * Jaccard similarity on word sets — simple, no dependencies.
   * Returns 0.0 (no overlap) to 1.0 (identical).
   */
  private similarityScore(a: string, b: string): number {
    const wordsA = new Set(a.toLowerCase().split(/\s+/));
    const wordsB = new Set(b.toLowerCase().split(/\s+/));
    const intersection = new Set([...wordsA].filter(w => wordsB.has(w)));
    const union        = new Set([...wordsA, ...wordsB]);
    return union.size === 0 ? 0 : intersection.size / union.size;
  }

  // ─── PASS 3: CODE SANITY CHECK ────────────────────────────────────────

  private passCodeSanity(
    cases:    GeneratedTestCase[],
    warnings: ValidationWarning[],
    errors:   ValidationError[]
  ): GeneratedTestCase[] {

    return cases.filter(tc => {
      let shouldRemove = false;

      for (const { pattern, message } of SUSPICIOUS_PATTERNS) {
        if (pattern.test(tc.playwrightCode)) {
          // Selenium usage is a hard error — the test will definitely fail at runtime.
          const isFatal = pattern.source.includes('driver') ||
                          pattern.source.includes('findElement');

          if (isFatal) {
            errors.push({ testName: tc.name, message, removed: true });
            shouldRemove = true;
          } else {
            warnings.push({ testName: tc.name, message });
          }
        }
      }

      // Check for required `await` on async Playwright calls.
      // If the code has homePage.search( but no await before it → broken.
      const asyncCalls = tc.playwrightCode.match(/homePage\.|searchPage\.|productPage\./g) ?? [];
      const awaitCount = (tc.playwrightCode.match(/await\s+(homePage|searchPage|productPage)\./g) ?? []).length;

      if (asyncCalls.length > 0 && awaitCount === 0) {
        warnings.push({
          testName: tc.name,
          message: 'Page object calls detected but no "await" found — async calls may be missing await',
        });
      }

      return !shouldRemove;
    });
  }

  // ─── PASS 4: FIXTURE CHECK ────────────────────────────────────────────

  /**
   * Detect references to fixtures that don't exist in testFixture.ts.
   * E.g., if AI writes `cartPage.checkout()` — that fixture doesn't exist.
   */
  private passFixtureCheck(
    cases:    GeneratedTestCase[],
    warnings: ValidationWarning[],
    _errors:  ValidationError[]
  ): GeneratedTestCase[] {

    // Regex: find identifiers used like fixture.method() in the test code
    const fixtureUsagePattern = /\b([a-z][a-zA-Z]+Page)\b/g;

    return cases.map(tc => {
      const matches = [...tc.playwrightCode.matchAll(fixtureUsagePattern)];
      const usedFixtures = [...new Set(matches.map(m => m[1]))];

      const unknownFixtures = usedFixtures.filter(f => !ALLOWED_FIXTURES.includes(f));

      if (unknownFixtures.length > 0) {
        warnings.push({
          testName: tc.name,
          message: `References unknown fixture(s): ${unknownFixtures.join(', ')}. ` +
                   `Allowed: ${ALLOWED_FIXTURES.join(', ')}. ` +
                   `Add the fixture to testFixture.ts before running.`,
        });
      }

      return tc;
    });
  }
}
