#!/usr/bin/env ts-node
/**
 * ============================================================
 * FILE: scripts/generate-tests.ts
 * ============================================================
 * CLI ENTRY POINT — AI Test Case Generation
 *
 * USAGE:
 *   npx ts-node --project tsconfig.scripts.json scripts/generate-tests.ts
 *
 *   Or via npm:
 *   npm run generate:tests
 *
 * WHAT IT DOES:
 *   1. Prompts you for a feature description (or reads from --feature flag)
 *   2. Sends description to Groq AI
 *   3. AI generates a complete Playwright .spec.ts file
 *   4. TestValidator removes duplicates + checks for AI mistakes
 *   5. TestPrioritizer sorts tests by risk + impact
 *   6. Writes the final .spec.ts to generated-tests/
 *   7. Prints a summary + the execution order
 *
 * EXAMPLES:
 *   # Interactive mode — prompts for description
 *   npm run generate:tests
 *
 *   # With feature flag (non-interactive, good for CI)
 *   npm run generate:tests -- --feature "Product search with keyword filtering"
 *
 *   # With output directory override
 *   npm run generate:tests -- --feature "Cart checkout" --output tests/generated/
 * ============================================================
 */

import * as readline from 'readline';
import * as path     from 'path';
import * as fs       from 'fs';
import * as dotenv   from 'dotenv';

// Load .env FIRST before importing anything that reads process.env
dotenv.config();

import { TestCaseGenerator } from '../ai-agent/TestCaseGenerator';
import { TestValidator }     from '../ai-agent/TestValidator';
import { TestPrioritizer }   from '../ai-agent/TestPrioritizer';

// ─── CLI ARGUMENT PARSING ─────────────────────────────────────────────────

function parseArgs(): { feature?: string; output: string } {
  const args = process.argv.slice(2);
  let feature: string | undefined;
  let output = 'generated-tests';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--feature' && args[i + 1]) {
      feature = args[++i];
    }
    if (args[i] === '--output' && args[i + 1]) {
      output = args[++i];
    }
  }

  return { feature, output };
}

// ─── INTERACTIVE PROMPT ───────────────────────────────────────────────────

async function promptForFeature(): Promise<string> {
  const rl = readline.createInterface({
    input:  process.stdin,
    output: process.stdout,
  });

  console.log('\n' + '═'.repeat(60));
  console.log('  🤖 AI QA Agent — Test Case Generator');
  console.log('═'.repeat(60));
  console.log('\nDescribe the feature you want to test.');
  console.log('Be specific: include user actions, expected outcomes, edge cases.');
  console.log('\nExample:');
  console.log('  "Product search: Users can search for products by keyword.');
  console.log('   Results page shows product cards with title and price.');
  console.log('   Empty search shows all products. Invalid keyword shows no results."');
  console.log('\nPress Enter twice when done.\n');

  return new Promise((resolve) => {
    const lines: string[] = [];

    rl.on('line', (line) => {
      if (line === '' && lines.length > 0 && lines[lines.length - 1] === '') {
        rl.close();
        resolve(lines.slice(0, -1).join('\n'));
      } else {
        lines.push(line);
      }
    });

    rl.on('close', () => {
      resolve(lines.join('\n'));
    });
  });
}

// ─── MAIN ─────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const { feature: argFeature, output } = parseArgs();

  // ── Get feature description ──────────────────────────────────────────
  const featureDescription = argFeature ?? await promptForFeature();

  if (!featureDescription.trim()) {
    console.error('❌ No feature description provided. Exiting.');
    process.exit(1);
  }

  console.log('\n' + '─'.repeat(60));
  console.log('📝 Feature Description:');
  console.log('─'.repeat(60));
  console.log(featureDescription);
  console.log('─'.repeat(60) + '\n');

  // ── Step 1: Generate tests via Groq AI ──────────────────────────────
  console.log('🤖 Step 1/3: Generating test cases with Groq AI...\n');

  const generator = new TestCaseGenerator();
  const suite     = await generator.generateTests(featureDescription, output);

  console.log(`\n✅ Generated ${suite.testCases.length} test cases.`);
  console.log(`   Model: ${suite.model} | Tokens: ${suite.totalTokens}\n`);

  // ── Step 2: Validate and deduplicate ────────────────────────────────
  console.log('🔍 Step 2/3: Validating and deduplicating...\n');

  const validator       = new TestValidator();
  const validationResult = validator.validate(suite);

  if (validationResult.removedCount > 0) {
    console.log(`   Removed ${validationResult.removedCount} test(s) (duplicates/invalid).`);
  }
  console.log(`   ${validationResult.validatedCount} valid tests remaining.\n`);

  if (!validationResult.isValid) {
    console.error('❌ Validation produced errors. Check the output above.');
    process.exit(1);
  }

  // ── Step 3: Prioritize by risk + impact ─────────────────────────────
  console.log('📊 Step 3/3: Prioritizing by risk + impact...\n');

  const prioritizer      = new TestPrioritizer();
  const prioritizedSuite = prioritizer.prioritize(validationResult.validatedSuite);

  // ── Final summary ────────────────────────────────────────────────────
  const outputFile = path.join(output, suite.fileName);

  console.log('\n' + '═'.repeat(60));
  console.log('  ✅ Test Generation Complete');
  console.log('═'.repeat(60));
  console.log(`  Feature   : ${suite.featureName}`);
  console.log(`  Tests     : ${prioritizedSuite.testCases.length}`);
  console.log(`  File      : ${outputFile}`);
  console.log(`  Est. time : ${prioritizedSuite.executionEstimate}`);
  console.log('\n  Execution order:');

  prioritizedSuite.testCases.forEach(tc => {
    const priorityIcon = { critical: '🔴', high: '🟠', medium: '🟡', low: '🟢' }[tc.priority] ?? '⚪';
    console.log(
      `  ${String(tc.executionOrder).padStart(2)}. ${priorityIcon} ` +
      `[${tc.category.padEnd(10)}] ${tc.name}`
    );
  });

  console.log('\n  Next steps:');
  console.log(`  1. Review: cat "${outputFile}"`);
  console.log(`  2. Run:    npx playwright test "${outputFile}" --headed`);
  console.log(`  3. Commit: git add "${outputFile}"`);
  console.log('\n  ⚠️  Always review AI-generated tests before committing to CI.\n');
}

// ─── RUN ──────────────────────────────────────────────────────────────────

main().catch(error => {
  console.error('\n❌ Test generation failed:');
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
