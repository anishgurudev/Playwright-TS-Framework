/**
 * ============================================================
 * FILE: ai-agent/TestCaseGenerator.ts
 * ============================================================
 * PURPOSE:
 *   Takes a plain-English feature description and generates a
 *   complete, runnable Playwright .spec.ts test file using Groq.
 *
 * FLOW:
 *   Feature description (string)
 *     → buildGenerationPrompt()       — structures the AI request
 *     → GroqClient.chat()             — Groq returns JSON payload
 *     → parseGeneratedTests()         — validates + extracts test cases
 *     → GeneratedTestSuite            — typed result returned to caller
 *
 * WHO CALLS THIS:
 *   scripts/generate-tests.ts  (CLI entry point)
 *   Used standalone — never called during test execution.
 *
 * JAVA EQUIVALENT:
 *   Like a factory that reads a requirements doc and produces
 *   skeleton TestNG test classes — but AI-driven, not templated.
 * ============================================================
 */

import * as path from 'path';
import * as fs   from 'fs';
import { getGroqClient } from './GroqClient';
import { Logger }        from '../utils/Logger';

const logger = new Logger('TestCaseGenerator');

// ─── TYPES ────────────────────────────────────────────────────────────────

/** A single generated test case before it becomes TypeScript */
export interface GeneratedTestCase {
  name:          string;    // e.g. "search returns results for valid keyword"
  description:   string;   // What this test verifies
  priority:      'critical' | 'high' | 'medium' | 'low';
  category:      'smoke' | 'regression' | 'e2e' | 'negative';
  steps:         string[];  // Plain-English steps: ["navigate to home", "search for plates"]
  assertions:    string[];  // Plain-English assertions: ["results count > 0"]
  playwrightCode: string;  // Full ready-to-run TypeScript test body
}

/** The full suite returned by generateTests() */
export interface GeneratedTestSuite {
  featureName:   string;
  fileName:      string;   // e.g. "search-feature.spec.ts"
  testCases:     GeneratedTestCase[];
  fullFileCode:  string;   // Complete .spec.ts file content — write directly to disk
  generatedAt:   string;
  model:         string;
  totalTokens:   number;
}

/** Shape of the JSON the AI model returns */
interface AIGeneratedPayload {
  featureName:  string;
  testCases: Array<{
    name:          string;
    description:   string;
    priority:      string;
    category:      string;
    steps:         string[];
    assertions:    string[];
    playwrightCode: string;
  }>;
  imports:      string;   // import statements block
  setupCode:    string;   // beforeEach / describe wrapper
}

// ─── SYSTEM PROMPT ────────────────────────────────────────────────────────
// This is the most important part — it gives the AI its "job description"
// and enforces the exact JSON schema we need.

const GENERATION_SYSTEM_PROMPT = `
You are an expert Playwright TypeScript automation engineer.
Your job is to generate complete, production-ready Playwright test cases
from feature descriptions.

FRAMEWORK CONTEXT:
- Tests use our custom fixture: import { test, expect } from '../../fixtures/testFixture'
- Available fixtures: { homePage, searchPage, productPage }
- HomPage methods: open(), search(keyword), getCartItemCount(), clickLogo()
- SearchPage methods: waitForResultsToLoad(), getResultCount(), sortBy(), clickProductByIndex()
- All actions are already wrapped with auto-wait and retry — no raw page.locator() in tests
- Assertions use Playwright expect() — e.g. expect(count).toBeGreaterThan(0)

RULES:
1. Every test must be INDEPENDENT — no shared state between tests
2. Follow Arrange → Act → Assert structure inside each test
3. Use test.skip() for conditional skips, not if/throw
4. Data-driven tests use for...of loops over scenario arrays
5. Never use raw selectors in test files — use page object methods only
6. Group tests with test.describe() — smoke tests first, then regression

OUTPUT FORMAT:
Respond ONLY with a JSON object matching this exact schema. No markdown, no explanation.

{
  "featureName": "string — human readable feature name",
  "testCases": [
    {
      "name": "string — test name (lowercase, spaces, no special chars)",
      "description": "string — what this test verifies",
      "priority": "critical | high | medium | low",
      "category": "smoke | regression | e2e | negative",
      "steps": ["array of plain-English steps"],
      "assertions": ["array of plain-English assertions"],
      "playwrightCode": "string — complete test body code (the async ({ fixtures }) => { ... } part only)"
    }
  ],
  "imports": "string — the import statements needed at the top of the file",
  "setupCode": "string — any beforeEach or describe wrapper setup needed"
}
`.trim();

// ─── TEST CASE GENERATOR CLASS ────────────────────────────────────────────

export class TestCaseGenerator {

  /**
   * Generate a complete Playwright test suite from a feature description.
   *
   * @param featureDescription  Plain English description of the feature to test.
   *                            Can be a user story, acceptance criteria, or free text.
   * @param outputDir           Where to write the generated .spec.ts file
   *
   * EXAMPLE:
   *   const suite = await generator.generateTests(
   *     `Search feature: Users can search for products by keyword.
   *      When the search returns results, each product shows a title and price.
   *      When nothing matches, a "no results" message is shown.`,
   *     'generated-tests/'
   *   );
   */
  async generateTests(
    featureDescription: string,
    outputDir: string = 'generated-tests'
  ): Promise<GeneratedTestSuite> {

    logger.info(`Generating tests for feature:\n"${featureDescription.slice(0, 100)}..."`);

    const client = getGroqClient();

    // Build the user message with the feature description.
    const userMessage = this.buildUserMessage(featureDescription);

    // Call Groq — this is where AI magic happens.
    // We type the response as AIGeneratedPayload so TypeScript knows the shape.
    const response = await client.chat<AIGeneratedPayload>([
      { role: 'system', content: GENERATION_SYSTEM_PROMPT },
      { role: 'user',   content: userMessage },
    ], {
      temperature: 0.2,   // Low = consistent, predictable code output
      maxTokens:   4096,
    });

    const payload = response.data;

    logger.info(`✓ AI generated ${payload.testCases.length} test cases for "${payload.featureName}"`);

    // Convert AI payload → typed GeneratedTestCase array
    const testCases: GeneratedTestCase[] = payload.testCases.map(tc => ({
      name:          tc.name,
      description:   tc.description,
      priority:      tc.priority as GeneratedTestCase['priority'],
      category:      tc.category as GeneratedTestCase['category'],
      steps:         tc.steps,
      assertions:    tc.assertions,
      playwrightCode: tc.playwrightCode,
    }));

    // Build the complete .spec.ts file content from AI output.
    const fileName     = this.toFileName(payload.featureName);
    const fullFileCode = this.assembleFileCode(payload, fileName);

    // Write the file to disk.
    this.writeTestFile(outputDir, fileName, fullFileCode);

    const suite: GeneratedTestSuite = {
      featureName:  payload.featureName,
      fileName:     fileName,
      testCases:    testCases,
      fullFileCode: fullFileCode,
      generatedAt:  new Date().toISOString(),
      model:        response.model,
      totalTokens:  response.totalTokens,
    };

    logger.info(`✓ Test file written: ${path.join(outputDir, fileName)}`);
    return suite;
  }

  // ─── PRIVATE HELPERS ──────────────────────────────────────────────────

  private buildUserMessage(featureDescription: string): string {
    return [
      'Generate comprehensive Playwright test cases for the following feature:',
      '',
      '---FEATURE DESCRIPTION---',
      featureDescription,
      '---END DESCRIPTION---',
      '',
      'Generate test cases covering:',
      '- Happy path (valid inputs, expected outcomes)',
      '- Edge cases (empty input, boundary values)',
      '- Negative cases (invalid input, error states)',
      '- At least 1 smoke test and 2 regression tests',
      '',
      'Use only the fixture methods listed in the system prompt.',
      'Respond with the JSON object only.',
    ].join('\n');
  }

  /**
   * Assembles the complete .spec.ts file from the AI-generated payload.
   * This is a template that wraps the AI's test bodies in proper file structure.
   */
  private assembleFileCode(payload: AIGeneratedPayload, fileName: string): string {
    const header = [
      `/**`,
      ` * AUTO-GENERATED by AI QA Agent (Groq: ${aiConfig()})`,
      ` * Feature: ${payload.featureName}`,
      ` * Generated: ${new Date().toISOString()}`,
      ` *`,
      ` * ⚠️  Review before committing. AI-generated code needs human validation.`,
      ` * Edit this file freely — it will NOT be regenerated automatically.`,
      ` */`,
      '',
    ].join('\n');

    const imports = [
      `import { test, expect } from '../../fixtures/testFixture';`,
      `import { loadTestData } from '../../utils/DataUtils';`,
      payload.imports || '',
    ].filter(Boolean).join('\n');

    // Group test cases by category for the describe blocks
    const smokeTests      = payload.testCases.filter(t => t.category === 'smoke');
    const regressionTests = payload.testCases.filter(t => t.category === 'regression');
    const e2eTests        = payload.testCases.filter(t => t.category === 'e2e');
    const negativeTests   = payload.testCases.filter(t => t.category === 'negative');

    const buildDescribeBlock = (label: string, tests: typeof payload.testCases): string => {
      if (tests.length === 0) return '';
      const testBodies = tests.map(tc =>
        [
          `    /**`,
          `     * ${tc.description}`,
          `     * Priority: ${tc.priority}`,
          `     * Steps: ${tc.steps.join(' → ')}`,
          `     */`,
          `    test('${tc.name}', async ({ homePage, searchPage, productPage, page }) => {`,
          tc.playwrightCode.split('\n').map(line => `      ${line}`).join('\n'),
          `    });`,
        ].join('\n')
      ).join('\n\n');

      return [
        `  test.describe('${label}', () => {`,
        '',
        testBodies,
        '',
        `  });`,
      ].join('\n');
    };

    const suiteBody = [
      buildDescribeBlock('Smoke', smokeTests),
      buildDescribeBlock('Regression', regressionTests),
      buildDescribeBlock('E2E Flows', e2eTests),
      buildDescribeBlock('Negative Cases', negativeTests),
    ].filter(Boolean).join('\n\n');

    return [
      header,
      imports,
      '',
      `test.describe('${payload.featureName}', () => {`,
      '',
      payload.setupCode || '',
      '',
      suiteBody,
      '',
      `});`,
      '',
    ].join('\n');
  }

  /** Convert "Search Feature" → "search-feature.spec.ts" */
  private toFileName(featureName: string): string {
    return featureName
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim() + '.spec.ts';
  }

  private writeTestFile(outputDir: string, fileName: string, code: string): void {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    const filePath = path.join(outputDir, fileName);
    fs.writeFileSync(filePath, code, 'utf-8');
  }
}

// Helper for the file header comment
function aiConfig(): string {
  try {
    const { aiConfig } = require('../config/env');
    return aiConfig.model;
  } catch {
    return 'unknown-model';
  }
}
