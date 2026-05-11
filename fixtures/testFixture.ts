/**
 * FILE: fixtures/testFixture.ts
 * Custom Playwright fixtures — automatic setup/teardown per test.
 * Self-healing report is attached automatically on test completion.
 *
 * JAVA EQUIVALENT: BaseTest.java + TestListeners.java
 *
 * Zero boilerplate in test files — just declare the fixture you need:
 *   test('my test', async ({ homePage }) => { ... })
 */

import { test as base, expect, type TestInfo } from '@playwright/test';
import { HomePage }   from '../pages/HomePage';
import { SearchPage } from '../pages/SearchPage';
import { logConfig }  from '../config/env';

// ─── Fixture types ────────────────────────────────────────────────────────

type CustomFixtures = {
  homePage:   HomePage;
  searchPage: SearchPage;
};

// ─── Helper: attach healing report to Playwright HTML report ──────────────

async function attachHealingReport(
  pageObj:  HomePage | SearchPage,
  testInfo: TestInfo
): Promise<void> {
  if (!pageObj.wasHealingTriggered()) return;

  const log     = pageObj.getHealingLog();
  const summary = {
    testTitle:      testInfo.title,
    healingCount:   log.length,
    timestamp:      new Date().toISOString(),
    events:         log,
    recommendation: 'Update the broken selectors in locators/*.ts to the healed versions.',
  };

  await testInfo.attach('🩹 Self-Healing Report', {
    body:        Buffer.from(JSON.stringify(summary, null, 2), 'utf-8'),
    contentType: 'application/json',
  });

  console.log(
    `\n🩹 HEALING SUMMARY for "${testInfo.title}":\n` +
    `   ${log.length} selector(s) healed during this test.\n` +
    log.map(e => {
      const ev = e as {
        healed: boolean; originalSelector: string;
        healedSelector: string | null; healedBy: string | null; totalTimeMs: number;
      };
      return (
        `   ${ev.healed ? '✅' : '❌'} ` +
        `"${ev.originalSelector}" → "${ev.healedSelector ?? 'FAILED'}" ` +
        `via ${ev.healedBy ?? 'none'} (${ev.totalTimeMs}ms)`
      );
    }).join('\n') +
    `\n   ⚠️  Update locators/*.ts with healed selectors permanently.\n`
  );
}

// ─── Extended test ────────────────────────────────────────────────────────

export const test = base.extend<CustomFixtures>({

  homePage: async ({ page }, use, testInfo) => {
    const homePage = new HomePage(page);
    await homePage.open();
    await use(homePage);
    await attachHealingReport(homePage, testInfo);
  },

  searchPage: async ({ page }, use, testInfo) => {
    const searchPage = new SearchPage(page);
    await use(searchPage);
    await attachHealingReport(searchPage, testInfo);
  },

});

// ─── Hooks ────────────────────────────────────────────────────────────────

test.beforeAll(async () => {
  logConfig();
});

test.beforeEach(async ({}, testInfo) => {
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`▶ Starting: "${testInfo.title}"`);
  if (testInfo.retry > 0) {
    console.log(`  ⚠️  Retry ${testInfo.retry}/${testInfo.project.retries}`);
  }
  console.log(`${'─'.repeat(60)}\n`);
});

test.afterEach(async ({}, testInfo) => {
  const status   = testInfo.status === 'passed' ? '✅ PASSED' : '❌ FAILED';
  const duration = (testInfo.duration / 1000).toFixed(2);
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`${status}: "${testInfo.title}" (${duration}s)`);
  if (testInfo.status !== 'passed') {
    console.log(`  Error: ${testInfo.error?.message ?? 'unknown'}`);
    console.log(`  Run: npx playwright show-report`);
  }
  console.log(`${'─'.repeat(60)}\n`);
});

export { expect };
