#!/usr/bin/env ts-node
/**
 * ============================================================
 * FILE: scripts/show-healing-report.ts
 * ============================================================
 * CLI ENTRY POINT — Healing Store Reporter
 *
 * USAGE:
 *   npm run healing:report
 *   npx ts-node --project tsconfig.scripts.json scripts/show-healing-report.ts
 *
 * WHAT IT SHOWS:
 *   - All selectors that were ever healed (from healing-store/healed-selectors.json)
 *   - Usage counts and success rates
 *   - Which layer healed each one (stored / fallback-chain / groq-ai)
 *   - Groq API tokens consumed per selector
 *   - Actionable advice: which locators in locators/*.ts to update
 *
 * WHY THIS MATTERS:
 *   Self-healing is a SAFETY NET, not a permanent fix.
 *   The real fix is updating the broken locator in locators/*.ts.
 *   This report shows exactly which locators need updating.
 *
 *   If you see the same selector healed repeatedly:
 *     → It's a brittle locator that keeps breaking
 *     → Update it to the healed version permanently
 *     → Future tests will never need healing for it again
 * ============================================================
 */

import * as dotenv from 'dotenv';
dotenv.config();

import { JsonSelectorStore }  from '../self-healing/HealingStore';
import { formatDuration }     from '../utils/HealingUtils';

// ─── HELPERS ──────────────────────────────────────────────────────────────

function pad(str: string, len: number): string {
  return str.length >= len ? str.slice(0, len - 3) + '...' : str.padEnd(len);
}

function bar(rate: number, width: number = 10): string {
  const filled = Math.round(rate * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

function healedByIcon(healedBy: string): string {
  switch (healedBy) {
    case 'stored':         return '💾';  // Retrieved from store (free)
    case 'fallback-chain': return '🔗';  // Auto-generated fallback (free)
    case 'groq-ai':        return '🤖';  // Groq AI (costs tokens)
    default:               return '❓';
  }
}

// ─── MAIN ─────────────────────────────────────────────────────────────────

function main(): void {
  const store   = new JsonSelectorStore();
  const entries = store.getAll();

  console.log('\n' + '═'.repeat(70));
  console.log('  🩹 Self-Healing Framework — Selector Store Report');
  console.log('═'.repeat(70));
  console.log(`  Total healed selectors: ${entries.length}`);
  console.log(`  Store file: healing-store/healed-selectors.json`);
  console.log('═'.repeat(70) + '\n');

  if (entries.length === 0) {
    console.log('  No selectors have been healed yet.');
    console.log('  Run your tests — healing is triggered automatically on locator failures.\n');
    return;
  }

  // ── Summary statistics ───────────────────────────────────────────────
  const totalUsages      = entries.reduce((s, e) => s + e.usageCount,    0);
  const totalSuccesses   = entries.reduce((s, e) => s + e.successCount,  0);
  const groqAICount      = entries.filter(e => e.healedBy === 'groq-ai').length;
  const fallbackCount    = entries.filter(e => e.healedBy === 'fallback-chain').length;
  const storedCount      = entries.filter(e => e.healedBy === 'stored').length;
  const overallSuccessRate = totalUsages > 0 ? totalSuccesses / totalUsages : 0;

  console.log('  📊 Summary');
  console.log('  ' + '─'.repeat(50));
  console.log(`  Total usages        : ${totalUsages}`);
  console.log(`  Overall success rate: ${bar(overallSuccessRate)} ${(overallSuccessRate * 100).toFixed(1)}%`);
  console.log(`  Healed by`);
  console.log(`    💾 Stored cache   : ${storedCount} selector(s)`);
  console.log(`    🔗 Fallback chain : ${fallbackCount} selector(s) (free)`);
  console.log(`    🤖 Groq AI        : ${groqAICount} selector(s) (token cost)`);
  console.log();

  // ── Sort by usage count desc — most active entries first ─────────────
  const sorted = [...entries].sort((a, b) => b.usageCount - a.usageCount);

  // ── Detailed table ───────────────────────────────────────────────────
  console.log('  📋 Healed Selectors (sorted by usage, most active first)');
  console.log('  ' + '─'.repeat(68));
  console.log(
    '  ' +
    pad('Original Selector', 28) + ' │ ' +
    pad('Healed Selector', 28)   + ' │ ' +
    'By │ ' +
    'Used │ ' +
    'Rate'
  );
  console.log('  ' + '─'.repeat(68));

  sorted.forEach((entry, idx) => {
    const successBar = bar(entry.successRate, 5);

    console.log(
      `  ${String(idx + 1).padStart(2)}. ` +
      `${pad(entry.originalSelector, 26)} │ ` +
      `${pad(entry.healedSelector,   26)} │ ` +
      `${healedByIcon(entry.healedBy)} │ ` +
      `${String(entry.usageCount).padStart(3)}x │ ` +
      `${successBar} ${(entry.successRate * 100).toFixed(0)}%`
    );
  });

  console.log('  ' + '─'.repeat(68));

  // ── Low success rate warning ─────────────────────────────────────────
  const lowSuccessEntries = entries.filter(e => e.usageCount >= 3 && e.successRate < 0.5);

  if (lowSuccessEntries.length > 0) {
    console.log('\n  ⚠️  Low Success Rate Selectors (needs re-healing or manual fix):');
    console.log('  ' + '─'.repeat(50));
    lowSuccessEntries.forEach(e => {
      console.log(`  ❌ "${e.healedSelector}" (${(e.successRate * 100).toFixed(0)}% success, ${e.usageCount} uses)`);
      console.log(`     Original: "${e.originalSelector}"`);
      console.log(`     → This healed selector is also becoming unstable. Update the source locator.`);
    });
  }

  // ── Actionable recommendations ───────────────────────────────────────
  console.log('\n  📌 Recommended Actions (update these locators permanently)');
  console.log('  ' + '─'.repeat(60));

  entries
    .filter(e => e.usageCount >= 2)  // Only show selectors used more than once
    .sort((a, b) => b.usageCount - a.usageCount)
    .forEach(entry => {
      console.log(`\n  Selector that broke ${entry.usageCount}x:`);
      console.log(`    Old: "${entry.originalSelector}"`);
      console.log(`    New: "${entry.healedSelector}"`);
      console.log(`    → Find "${entry.originalSelector}" in locators/*.ts and replace it.`);
    });

  if (entries.every(e => e.usageCount < 2)) {
    console.log('  All healed selectors have been used only once.');
    console.log('  Monitor the store over more test runs before making permanent changes.');
  }

  // ── Cost report (Groq tokens) ─────────────────────────────────────────
  if (groqAICount > 0) {
    console.log('\n  💰 Groq AI Usage');
    console.log('  ' + '─'.repeat(40));
    console.log(`  Selectors healed via Groq AI : ${groqAICount}`);
    console.log(`  Estimated cost               : Very low (Groq free tier covers this)`);
    console.log(`  Note: Once stored, healed selectors are FREE on subsequent uses.`);
  }

  console.log('\n' + '═'.repeat(70));
  console.log('  Legend: 💾 Stored cache  🔗 Fallback chain  🤖 Groq AI');
  console.log('═'.repeat(70) + '\n');
}

// ─── RUN ──────────────────────────────────────────────────────────────────

main();
