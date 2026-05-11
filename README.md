# 🎭 AI-Powered Self-Healing Playwright Framework
### TypeScript + Playwright + Groq AI | Beginner-Friendly Guide

> **Built for:** Restaurantware.com e-commerce testing
> **Stack:** TypeScript · Playwright · Groq AI (llama-3.3-70b-versatile)
> **Pattern:** Page Object Model · Self-Healing · AI Test Generation

---

## 📋 Table of Contents

1. [What is this framework?](#1-what-is-this-framework)
2. [Project structure](#2-project-structure)
3. [Setup from scratch](#3-setup-from-scratch)
4. [How Playwright works here — with examples](#4-how-playwright-works-here--with-examples)
5. [How to write a new test — step by step](#5-how-to-write-a-new-test--step-by-step)
6. [How self-healing works](#6-how-self-healing-works)
7. [AI test generation](#7-ai-test-generation)
8. [Running tests](#8-running-tests)
9. [Reports and debugging](#9-reports-and-debugging)
10. [Configuration reference](#10-configuration-reference)
11. [Java → Playwright cheatsheet](#11-java--playwright-cheatsheet)

---

## 1. What is this framework?

This framework does **two things** that a standard Playwright setup does not:

**Thing 1 — Self-healing selectors:**
When a CSS selector breaks (e.g. a developer renames a class), the framework
automatically finds the element using a 3-layer recovery chain — without
failing the test and without calling the AI unless truly necessary.

**Thing 2 — AI test generation:**
Describe a feature in plain English and the AI writes a complete, runnable
`.spec.ts` file for you — including smoke tests, regression tests, and
negative cases.

### The 4-layer architecture (from the system diagram)

```
┌─────────────────────────────────────────────────────────────────┐
│  Layer 1 (future): JIRA                                         │
│  Fetch user stories → feed to AI agent                          │
├─────────────────────────────────────────────────────────────────┤
│  Layer 2: AI QA AGENT  (ai-agent/)                              │
│  Groq generates + validates + prioritises test cases            │
├─────────────────────────────────────────────────────────────────┤
│  Layer 3: PLAYWRIGHT + BROWSER  (existing framework)            │
│  Cross-browser · Parallel · Detailed HTML reports               │
├─────────────────────────────────────────────────────────────────┤
│  Layer 4: SELF-HEALING + LEARNING LOOP  (self-healing/)         │
│  Detect → Analyse → AI suggests → Validate → Store → Reuse     │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Project structure

```
playwright-framework/
│
├── 📁 ai-agent/                    ← Layer 2: AI QA Agent
│   ├── GroqClient.ts               Groq API wrapper (auth, retry, rate-limit)
│   ├── TestCaseGenerator.ts        Feature description → .spec.ts file
│   ├── TestValidator.ts            Remove duplicates, catch AI mistakes
│   ├── TestPrioritizer.ts          Score tests by risk + impact
│   └── AutomationMapper.ts         Plain-English steps → Playwright code
│
├── 📁 self-healing/                ← Layer 4: Self-Healing Loop
│   ├── HealingEngine.ts            Orchestrates all 3 healing layers
│   ├── HealingInterceptor.ts       Wraps every action — catches failures silently
│   ├── DOMAnalyzer.ts              Captures DOM, screenshot, generates candidates
│   ├── SelectorHealer.ts           Calls Groq AI when fallback chain fails
│   └── HealingStore.ts             ISelectorStore interface + JSON implementation
│
├── 📁 base/
│   └── BasePage.ts                 Parent class all page objects extend
│                                   (wires HealingInterceptor into every page)
│
├── 📁 config/
│   ├── config.json                 Settings: browser, URL, headless, healing
│   └── env.ts                      Reads config.json + .env overrides
│
├── 📁 fixtures/
│   └── testFixture.ts              test.extend() — zero boilerplate in tests
│
├── 📁 locators/
│   ├── HomePageLocators.ts         WHERE elements are (CSS strings only)
│   └── SearchPageLocators.ts       Includes dynamic locator functions
│
├── 📁 pages/
│   ├── HomePage.ts                 HOW to interact with home page
│   └── SearchPage.ts               HOW to interact with search results
│
├── 📁 tests/
│   └── e2e/
│       ├── home.spec.ts            WHAT to verify on home page
│       └── search.spec.ts          WHAT to verify on search page
│
├── 📁 utils/
│   ├── ActionUtils.ts              click, fill, hover, getText (all logged)
│   ├── WaitUtils.ts                waitForVisible, waitForHidden, custom conditions
│   ├── RetryUtils.ts               Action-level retry with exponential backoff
│   ├── Logger.ts                   Coloured timestamped terminal logging
│   ├── DataUtils.ts                Load JSON test data, generate random values
│   └── HealingUtils.ts             Selector scoring, keyword extraction helpers
│
├── 📁 healing-store/
│   └── healed-selectors.json       Learned selector memory — grows over time
│
├── 📁 generated-tests/             AI-generated .spec.ts files land here
├── 📁 scripts/
│   ├── generate-tests.ts           CLI: describe feature → AI writes the test
│   └── show-healing-report.ts      CLI: print what the AI has healed so far
│
├── 📁 test-data/
│   └── testData.json               Test inputs and expected values
│
├── playwright.config.ts            Framework control room
├── tsconfig.json                   TypeScript compiler settings
├── tsconfig.scripts.json           ts-node settings for CLI scripts
├── package.json                    Dependencies and npm scripts
└── .env.example                    Template for secrets
```

---

## 3. Setup from scratch

### Step 1 — Install Node.js

Download the **LTS version** from https://nodejs.org

```bash
node --version    # must be v18 or higher
npm  --version    # must be v9 or higher
```

### Step 2 — Clone and install

```bash
git clone <repository-url>
cd playwright-framework
npm install
```

### Step 3 — Install Playwright browsers

```bash
npx playwright install
```

This downloads Chromium, Firefox, and WebKit — Playwright bundles its own
browsers so tests run consistently across machines.

### Step 4 — Create your `.env` file

```bash
cp .env.example .env
```

Open `.env` and fill in your Groq API key:

```dotenv
GROQ_API_KEY=your_groq_api_key_here
```

Get a free key at https://console.groq.com — no credit card needed.

### Step 5 — Verify everything works

```bash
npx playwright test tests/e2e/home.spec.ts --headed --project=chromium
```

You should see Chrome open, navigate to restaurantware.com, run the tests,
and report results.

---

## 4. How Playwright works here — with examples

This section explains the core concepts with real examples from this codebase.

---

### 4.1 The Browser → Context → Page hierarchy

```
Browser (Chrome)
  └── BrowserContext  (fresh session per test — own cookies, localStorage)
        └── Page  (one browser tab — this is what you interact with)
              └── Locator  (lazy pointer to a DOM element)
```

**In this framework you never create these manually.**
The fixture in `fixtures/testFixture.ts` creates them automatically before
each test and destroys them after. Your tests just declare what they need:

```typescript
// tests/e2e/home.spec.ts
test('search works', async ({ homePage }) => {
  // homePage fixture already:
  //   1. Created a BrowserContext (fresh cookies, no history)
  //   2. Created a Page (browser tab)
  //   3. Created HomePage(page) and called homePage.open()
  //   4. Navigated to restaurantware.com
  //   5. Dismissed any cookie banners / popups
  // You write ZERO setup code.
  await homePage.search('plates');
});
```

---

### 4.2 Auto-waiting — why Playwright rarely needs explicit waits

In Selenium you wrote this before every interaction:

```java
// SELENIUM — manual waiting every single time
WebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(10));
WebElement btn = wait.until(
    ExpectedConditions.elementToBeClickable(By.cssSelector(".add-to-cart"))
);
btn.click();
```

In Playwright, every action auto-waits:

```typescript
// PLAYWRIGHT — auto-wait is built in. Just click.
await locator.click();
// Before clicking, Playwright automatically waits for:
//   ✅ Element exists in the DOM
//   ✅ Element is visible (not display:none)
//   ✅ Element is not animating / moving
//   ✅ Element is enabled (not disabled)
//   ✅ Element is not covered by an overlay
```

This framework adds an extra layer on top via `WaitUtils.ts` for situations
auto-wait cannot handle — spinners, count checks, network calls:

```typescript
// pages/SearchPage.ts — wait for results to appear after a search
async waitForResultsToLoad(): Promise<void> {
  // Wait for the product grid container to appear
  await this.waitUtils.waitForVisible(this.productGrid);

  // Wait for at least 1 product card inside it
  await this.waitUtils.waitForCount(this.productItems, 1);
}
```

---

### 4.3 Locators are lazy — no more stale elements

**Selenium** — `findElement()` immediately queries the DOM and returns a
`WebElement`. If the DOM updates (React re-render, AJAX), that reference
becomes stale → `StaleElementReferenceException`.

```java
// SELENIUM — eager. Queries NOW. Goes stale if DOM updates.
WebElement searchBox = driver.findElement(By.id("search-input"));
// ... page updates ...
searchBox.sendKeys("plates"); // ← THROWS StaleElementReferenceException
```

**Playwright** — `locator()` returns a lazy description. The DOM query
happens fresh every time you interact:

```typescript
// PLAYWRIGHT — lazy. No DOM query here.
const searchBox = page.locator('#search-input');

// DOM query happens HERE, fresh each time:
await searchBox.fill('plates');    // queries DOM → fills
await searchBox.press('Enter');    // queries DOM again → fresh, never stale
```

In this framework, locators are defined in the page object constructor
and reused throughout the page class:

```typescript
// pages/HomePage.ts
constructor(page: Page) {
  super(page);
  // No DOM query here — just storing the description
  this.searchBox = this.locate(HomePageLocators.searchBox);
  this.cartIcon  = this.locate(HomePageLocators.cartIcon);
}

async search(keyword: string): Promise<void> {
  // DOM query happens here — always fresh
  await this.actionUtils.fill(this.searchBox, keyword, 'Search Box');
  await this.actionUtils.pressKey(this.searchBox, 'Enter');
}
```

---

### 4.4 The three-layer separation (POM)

Every page of the app is split across three layers. This is the Page Object
Model pattern — identical concept to your Java framework.

```
┌────────────────────────────────────────────────────────────┐
│  LOCATORS layer — "WHERE is the element?"                  │
│  locators/HomePageLocators.ts                              │
│    searchBox: 'input[type="search"]'    ← CSS string only  │
├────────────────────────────────────────────────────────────┤
│  PAGES layer — "HOW do I use it?"                          │
│  pages/HomePage.ts                                         │
│    async search(keyword) { fill + press Enter }            │
├────────────────────────────────────────────────────────────┤
│  TESTS layer — "WHAT should be true?"                      │
│  tests/e2e/home.spec.ts                                    │
│    expect(count).toBeGreaterThan(0)                        │
└────────────────────────────────────────────────────────────┘
```

**Real benefit:** A developer renames `.search-input` to `.header-search`.
Without POM: hunt through 15 test files.
With POM: update one line in `HomePageLocators.ts`.

---

### 4.5 How fixtures inject page objects automatically

`fixtures/testFixture.ts` uses Playwright's `test.extend()` to define
custom setup that runs before every test automatically:

```typescript
// fixtures/testFixture.ts
export const test = base.extend<CustomFixtures>({

  homePage: async ({ page }, use, testInfo) => {
    // ── SETUP (before test) ──────────────────────────────
    const homePage = new HomePage(page);
    await homePage.open();  // navigates to the site

    // ── TEST RUNS HERE ───────────────────────────────────
    await use(homePage);    // hand homePage to the test

    // ── TEARDOWN (after test) ────────────────────────────
    // Playwright auto-closes the browser context.
    // We also attach the healing report if any healing happened.
    await attachHealingReport(homePage, testInfo);
  },

});
```

When your test declares `{ homePage }`, Playwright:
1. Creates a fresh browser context
2. Creates a page (tab)
3. Runs the setup code above
4. Passes `homePage` into your test
5. After the test: runs teardown + closes context

Every test is completely isolated — no state leaks between tests.

---

### 4.6 async/await — the key syntax difference from Java

Every Playwright action returns a Promise. You must `await` it.

```typescript
// ❌ WRONG — forgot await. Code races ahead before actions finish.
page.goto('/search');
const count = page.locator('.product').count();  // count is a Promise, not a number!
console.log(count); // prints "[object Promise]"

// ✅ CORRECT — await every Playwright call
await page.goto('/search');
const count = await page.locator('.product').count();  // actual number
console.log(count); // prints 12
```

**Rule:** If a method returns `Promise<something>`, add `await` before it.
TypeScript will show an error if you use the result of a Promise as a value
without awaiting it — so the compiler catches most forgotten awaits.

---

### 4.7 Real example — full test walkthrough

Here is a complete test with every line explained:

```typescript
// tests/e2e/home.spec.ts

// Import our CUSTOM test — not @playwright/test directly.
// Our test has homePage, searchPage fixtures built in.
import { test, expect } from '../../fixtures/testFixture';

test.describe('Home Page', () => {

  test('search navigates to results page', async ({ homePage, page }) => {
    // ── ARRANGE ──────────────────────────────────────────────────────
    // Nothing to arrange — homePage fixture already:
    //   - Opened a fresh browser tab
    //   - Navigated to restaurantware.com
    //   - Dismissed cookie banner / email popup

    // ── ACT ──────────────────────────────────────────────────────────
    // Calls HomePage.search() which:
    //   1. Fills the search box with "plates"
    //   2. Presses Enter
    //   3. Waits for page to load
    //   (self-healing is active — if search box selector breaks, it heals)
    await homePage.search('plates');

    // ── ASSERT ───────────────────────────────────────────────────────
    // expect() is Playwright's assertion library.
    // .toHaveURL() retries for up to assertionTimeout (10s) before failing.
    // JAVA EQUIVALENT: Assert.assertTrue(driver.getCurrentUrl().contains("plates"))
    await expect(page).toHaveURL(/search|plates/i);
    // /search|plates/i = regex: URL contains "search" OR "plates", case-insensitive
  });

});
```

---

## 5. How to write a new test — step by step

Let's build tests for a **Product Detail Page** from scratch.

---

### Step 1 — Find the element selectors

**Option A — Playwright Codegen (easiest):**

```bash
npm run codegen
# Opens a browser with a code recorder.
# Click elements on the page and Playwright generates selectors.
```

**Option B — Chrome DevTools:**
1. Press `F12` to open DevTools
2. Press `Ctrl + Shift + C`
3. Click an element
4. Right-click the highlighted HTML → Copy → Copy selector

**Option C — Test a selector in the DevTools Console:**

```javascript
document.querySelector('h1.product-title')
// Returns the element if found, null if not
```

**Selector quality ranking (best → worst):**

```typescript
'[data-testid="add-to-cart"]'     // ← BEST: purpose-built for automation
'[aria-label="Add to Cart"]'      // ← GREAT: semantic, survives redesigns
'button[name="Add to Cart"]'      // ← GOOD: accessible name
'input[placeholder="Search"]'     // ← OK: for inputs only
'#add-to-cart-btn'                // ← OK: IDs are stable
'.add-to-cart'                    // ← RISKY: classes change
'//button[text()="Add to Cart"]'  // ← LAST RESORT: XPath
```

---

### Step 2 — Create the locators file

Create `locators/ProductPageLocators.ts`:

```typescript
// locators/ProductPageLocators.ts
//
// RULES:
//   ✅ Only raw selector STRINGS in this file
//   ✅ No imports, no logic, no Playwright types
//   ✅ Add `as const` at the end — makes values readonly
//   ✅ Use descriptive names that say WHAT the element is
//   ❌ Never write page.locator() here

export const ProductPageLocators = {

  // ── Product information ────────────────────────────────────────────
  productTitle:       'h1.productView-title, h1.product-title',
  productPrice:       '.price--withoutTax, .product-price',
  productDescription: '.productView-description, .product-description',
  stockStatus:        '.stock-status, [data-stock]',

  // ── Add to cart ────────────────────────────────────────────────────
  quantityInput:   'input[name="qty[]"], input#qty',
  addToCartButton: '#form-action-addToCart, button[data-action="add-to-cart"]',

  // ── Confirmation ───────────────────────────────────────────────────
  cartPreviewDropdown: '.previewCart, .cart-preview-dropdown',
  successToast:        '.alertBox--success, [data-alert="success"]',
  loadingSpinner:      '.loading-spinner, [data-loading]',

  // ── Dynamic locator FUNCTIONS ───────────────────────────────────────
  // Use when the selector depends on a runtime value.
  // JAVA EQUIVALENT: String.format(".option[value='%s']", optionLabel)
  productOption: (label: string): string =>
    `.product-options [data-value="${label}"], label:has-text("${label}")`,

} as const;
```

---

### Step 3 — Create the page object

Create `pages/ProductPage.ts`:

```typescript
// pages/ProductPage.ts
//
// RULES:
//   ✅ Extend BasePage — gets actionUtils, waitUtils, logger for free
//   ✅ Methods are async, return Promise<void> or Promise<value>
//   ✅ Each method does ONE user action
//   ❌ No expect() / assertions — those go in test files
//   ❌ No selector strings — those go in locators files

import { type Page } from '@playwright/test';
import { BasePage }            from '../base/BasePage';
import { ProductPageLocators } from '../locators/ProductPageLocators';
import { retryAction }         from '../utils/RetryUtils';

// Shape of data returned by getProductInfo()
interface ProductInfo {
  title:     string;
  price:     string;
  isInStock: boolean;
}

export class ProductPage extends BasePage {

  // ── Locator properties ─────────────────────────────────────────────
  // Created in constructor — lazy (no DOM query yet)
  private readonly productTitle;
  private readonly productPrice;
  private readonly quantityInput;
  private readonly addToCartBtn;
  private readonly cartPreview;
  private readonly successToast;
  private readonly loadingSpinner;

  constructor(page: Page) {
    super(page);  // ← MUST call super() — wires up actionUtils, waitUtils, logger
    //              actionUtils is actually HealingInterceptor — healing is automatic!

    this.productTitle   = this.locate(ProductPageLocators.productTitle);
    this.productPrice   = this.locate(ProductPageLocators.productPrice);
    this.quantityInput  = this.locate(ProductPageLocators.quantityInput);
    this.addToCartBtn   = this.locate(ProductPageLocators.addToCartButton);
    this.cartPreview    = this.locate(ProductPageLocators.cartPreviewDropdown);
    this.successToast   = this.locate(ProductPageLocators.successToast);
    this.loadingSpinner = this.locate(ProductPageLocators.loadingSpinner);
  }

  // ── Action methods ─────────────────────────────────────────────────

  /**
   * Set the quantity before adding to cart.
   * JAVA EQUIVALENT: quantityInput.clear(); quantityInput.sendKeys("2");
   */
  async setQuantity(quantity: number): Promise<void> {
    this.logger.info(`Setting quantity to: ${quantity}`);
    await this.actionUtils.clear(this.quantityInput, 'Quantity Input');
    await this.actionUtils.fill(this.quantityInput, String(quantity), 'Quantity Input');
  }

  /**
   * Click Add to Cart and wait for confirmation.
   * Waits for either cart preview OR success toast — different sites use different UI.
   */
  async clickAddToCart(): Promise<void> {
    this.logger.info('Clicking Add to Cart...');

    await this.actionUtils.click(this.addToCartBtn, 'Add to Cart Button');

    // Wait for spinner to disappear first
    await this.waitUtils.waitForSpinnerToDisappear(this.loadingSpinner);

    // Then wait for confirmation — cart preview OR success toast
    await this.waitUtils.waitForCondition(
      async () => {
        const preview = await this.cartPreview.isVisible();
        const toast   = await this.successToast.isVisible();
        return preview || toast;
      },
      'cart confirmation (preview or toast)',
      10_000
    );

    this.logger.info('✓ Added to cart.');
  }

  /**
   * Add to cart with automatic retry — use when animations cause timing issues.
   */
  async addToCartWithRetry(): Promise<void> {
    await retryAction(
      async () => await this.clickAddToCart(),
      'add to cart',
      3,    // try up to 3 times
      1000  // wait 1 second between attempts
    );
  }

  /**
   * Select a product option (size, colour, etc.)
   * Uses dynamic locator — selector built from the runtime label value.
   */
  async selectOption(optionLabel: string): Promise<void> {
    this.logger.info(`Selecting option: "${optionLabel}"`);
    // Dynamic locator: ProductPageLocators.productOption() is a FUNCTION
    const optionLocator = this.locate(ProductPageLocators.productOption(optionLabel));
    await this.actionUtils.click(optionLocator, `Option: ${optionLabel}`);
  }

  // ── Data getter methods ────────────────────────────────────────────
  // Return data for tests to assert on.
  // RULE: No assertions here — just get and return data.

  async getProductTitle(): Promise<string> {
    return await this.actionUtils.getText(this.productTitle, 'Product Title');
  }

  async getPrice(): Promise<string> {
    return await this.actionUtils.getText(this.productPrice, 'Product Price');
  }

  async getProductInfo(): Promise<ProductInfo> {
    const title     = await this.getProductTitle();
    const price     = await this.getPrice();
    const isInStock = await this.actionUtils.isEnabled(this.addToCartBtn);
    return { title, price, isInStock };
  }

  async isAddToCartEnabled(): Promise<boolean> {
    return await this.actionUtils.isEnabled(this.addToCartBtn);
  }
}
```

---

### Step 4 — Register the fixture

Open `fixtures/testFixture.ts` and add `productPage`:

```typescript
// fixtures/testFixture.ts — add to the existing file

import { ProductPage } from '../pages/ProductPage';  // ← ADD import

// 1. Add to the CustomFixtures type:
type CustomFixtures = {
  homePage:    HomePage;
  searchPage:  SearchPage;
  productPage: ProductPage;  // ← ADD THIS
};

// 2. Add inside test.extend<CustomFixtures>({...}):
productPage: async ({ page }, use, testInfo) => {
  const productPage = new ProductPage(page);
  await use(productPage);
  await attachHealingReport(productPage, testInfo);
},
```

---

### Step 5 — Write the test file

Create `tests/e2e/product.spec.ts`:

```typescript
// tests/e2e/product.spec.ts
//
// RULES:
//   ✅ Import from OUR fixture — not '@playwright/test' directly
//   ✅ Use page object methods only — no raw page.locator() here
//   ✅ Each test covers ONE scenario
//   ✅ Follow: Arrange → Act → Assert
//   ✅ Every test is independent — no shared state between tests
//   ❌ No selector strings in this file
//   ❌ No navigation logic — that lives in pages/

import { test, expect } from '../../fixtures/testFixture';

test.describe('Product Detail Page', () => {

  // ── Smoke tests — fast, high-level "does it work at all?" ───────────

  test.describe('Smoke: Core Content', () => {

    test('product title is visible and not empty', async ({
      homePage,
      searchPage,
      productPage,
    }) => {
      // ARRANGE + ACT: navigate to a product page via search
      await homePage.search('plates');
      await searchPage.waitForResultsToLoad();
      await searchPage.clickProductByIndex(1);  // 1 = first result

      // ASSERT: title should not be an empty string
      const title = await productPage.getProductTitle();

      // expect(actual).toBeGreaterThan(0) = "length must be positive"
      // JAVA EQUIVALENT: Assert.assertFalse(title.isEmpty(), "Title was empty")
      expect(
        title.length,
        'Product title should not be empty'  // ← custom failure message
      ).toBeGreaterThan(0);
    });

    test('product price contains a dollar sign', async ({
      homePage, searchPage, productPage,
    }) => {
      await homePage.search('plates');
      await searchPage.waitForResultsToLoad();
      await searchPage.clickProductByIndex(1);

      const price = await productPage.getPrice();

      // .toContain() = checks for substring
      // JAVA EQUIVALENT: Assert.assertTrue(price.contains("$"))
      expect(price).toContain('$');
    });

    test('Add to Cart button is enabled for in-stock product', async ({
      homePage, searchPage, productPage,
    }) => {
      await homePage.search('plates');
      await searchPage.waitForResultsToLoad();
      await searchPage.clickProductByIndex(1);

      const isEnabled = await productPage.isAddToCartEnabled();
      expect(isEnabled).toBe(true);
    });

  });

  // ── Regression tests — detailed functional verification ─────────────

  test.describe('Regression: Add to Cart', () => {

    test('adding product increases cart count', async ({
      homePage, searchPage, productPage,
    }) => {
      // ARRANGE
      await homePage.search('plates');
      await searchPage.waitForResultsToLoad();
      await searchPage.clickProductByIndex(1);

      // Skip if out of stock — don't fail, just skip
      // JAVA EQUIVALENT: Assume.assumeTrue(isEnabled)
      const canAdd = await productPage.isAddToCartEnabled();
      test.skip(!canAdd, 'Product is out of stock');

      // ACT: add to cart
      await productPage.clickAddToCart();

      // Navigate home to check cart badge
      await homePage.navigate('/');
      const cartCount = await homePage.getCartItemCount();

      // ASSERT: cart should have at least 1 item
      expect(
        cartCount,
        'Cart count should be > 0 after adding a product'
      ).toBeGreaterThan(0);
    });

  });

  // ── Data-driven tests — same logic, different inputs ─────────────────
  //
  // JAVA EQUIVALENT:
  //   @Test(dataProvider = "searchTerms")
  //   public void testTitle(String term, String keyword) { ... }

  const scenarios = [
    { searchTerm: 'round dinner plate', expectedKeyword: 'plate'     },
    { searchTerm: 'champagne flute',    expectedKeyword: 'champagne' },
    { searchTerm: 'cocktail glass',     expectedKeyword: 'glass'     },
  ];

  // for...of creates a SEPARATE test for each item — check the test runner,
  // you will see "product title matches: round dinner plate" etc.
  for (const scenario of scenarios) {
    test(`product title matches: ${scenario.searchTerm}`, async ({
      homePage, searchPage, productPage,
    }) => {
      await homePage.search(scenario.searchTerm);
      await searchPage.waitForResultsToLoad();
      await searchPage.clickProductByIndex(1);

      const title = await productPage.getProductTitle();

      // Case-insensitive check: keyword appears somewhere in the title
      expect(
        title.toLowerCase(),
        `Title for "${scenario.searchTerm}" should include "${scenario.expectedKeyword}"`
      ).toContain(scenario.expectedKeyword.toLowerCase());
    });
  }

});
```

---

### Step 6 — Run your new tests

```bash
# Run all product tests with visible browser
npx playwright test tests/e2e/product.spec.ts --headed

# Run just one test by name
npx playwright test -g "product title is visible" --headed

# Run and view the report
npx playwright test tests/e2e/product.spec.ts
npm run report
```

---

### Common assertion patterns

```typescript
// ── Value assertions ──────────────────────────────────────────────────
expect(title).toBe('Round White Dinner Plate');     // exact match
expect(title).toContain('Plate');                   // substring
expect(title).toMatch(/plate/i);                    // regex
expect(title).not.toBe('');                         // negation

// ── Number assertions ─────────────────────────────────────────────────
expect(count).toBeGreaterThan(0);
expect(count).toBeGreaterThanOrEqual(5);
expect(count).toBeLessThan(100);

// ── Boolean assertions ────────────────────────────────────────────────
expect(isVisible).toBe(true);
expect(isEnabled).toBeTruthy();   // any truthy value
expect(isDisabled).toBeFalsy();   // any falsy value

// ── Page-level assertions (auto-retry until true!) ────────────────────
await expect(page).toHaveURL(/\/search/);
await expect(page).toHaveTitle(/Restaurantware/);

// ── Element-level assertions (auto-retry until true!) ─────────────────
await expect(locator).toBeVisible();
await expect(locator).toBeEnabled();
await expect(locator).toHaveText('Add to Cart');
await expect(locator).toHaveCount(12);
await expect(locator).not.toBeVisible();
```

> **Important:** `await expect(locator).toBeVisible()` retries for up to
> `assertionTimeout` (10s). Much more reliable than
> `expect(await locator.isVisible()).toBe(true)` which only checks once.

---

### New page checklist

```
□ 1. Find selectors  → DevTools or npm run codegen
□ 2. Create          → locators/YourPageLocators.ts
□ 3. Create          → pages/YourPage.ts  (extends BasePage)
□ 4. Register        → add fixture to fixtures/testFixture.ts
□ 5. Write tests     → tests/e2e/yourPage.spec.ts
□ 6. Run             → npx playwright test tests/e2e/yourPage.spec.ts --headed
```

---

## 6. How self-healing works

This is the most unique part of the framework. Here is exactly what happens
when a selector breaks.

---

### 6.1 The problem self-healing solves

A developer renames a CSS class:

```html
<!-- Before -->
<button class="add-to-cart-btn">Add to Cart</button>

<!-- After developer refactor -->
<button class="product-cta-primary">Add to Cart</button>
```

Your test has:

```typescript
// locators/ProductPageLocators.ts
addToCartButton: '.add-to-cart-btn',   // ← now broken
```

Without healing: Test fails. You get a `Timeout` error. You investigate, find
the new class name, update the locator, commit, push.

With healing: The test pauses, tries to find the button using other strategies,
finds it by `aria-label` or text, continues the test, stores the healed selector,
and the next run uses the healed selector instantly — zero developer action.

---

### 6.2 The 3-layer healing chain

Every action in the framework routes through `HealingInterceptor.ts`.
When a locator fails, the interceptor runs through three layers in order:

```
ACTION FAILS
(e.g. locator('.add-to-cart-btn').click() → Timeout)
        │
        ▼
┌─────────────────────────────────────────────────────────────────────┐
│  LAYER 1 — Stored healed selectors  (FREE, INSTANT, ~0ms)           │
│                                                                      │
│  Check healing-store/healed-selectors.json for this exact           │
│  selector + page URL combination.                                   │
│                                                                      │
│  ".add-to-cart-btn" on "restaurantware.com/product/*"               │
│    → found: { healedSelector: '[aria-label="Add to Cart"]' }        │
│    → validate it still works on the current DOM                     │
│    → USE IT. Test continues. Zero API cost.                         │
│                                                                      │
│  IF not found or success rate < 50%: fall through to Layer 2       │
└────────────────────────────────┬────────────────────────────────────┘
                                 │ not found
                                 ▼
┌─────────────────────────────────────────────────────────────────────┐
│  LAYER 2 — Auto-generated fallback chain  (FREE, DOM analysis)      │
│                                                                      │
│  DOMAnalyzer.ts inspects the live DOM and generates candidates      │
│  by extracting keywords from the broken selector and trying         │
│  common attribute patterns in priority order:                       │
│                                                                      │
│  ".add-to-cart-btn" → keywords: ["add", "cart", "btn"]              │
│  Tries:                                                              │
│    [data-testid*="cart"]        confidence: 90%  → ❌ not found     │
│    [aria-label*="cart" i]       confidence: 85%  → ✅ FOUND!        │
│                                                                      │
│  → Test continues. Selector saved to store. Next run → Layer 1.    │
│                                                                      │
│  IF all candidates fail: fall through to Layer 3                   │
└────────────────────────────────┬────────────────────────────────────┘
                                 │ all failed
                                 ▼
┌─────────────────────────────────────────────────────────────────────┐
│  LAYER 3 — Groq AI suggestion  (PAID, last resort, ~1–3s)           │
│                                                                      │
│  DOMAnalyzer captures:                                               │
│    • Full page HTML (pruned: scripts/styles removed, 30KB max)      │
│    • Screenshot of current viewport                                  │
│    • The exact error message from Playwright                        │
│    • Surrounding DOM context near the broken element area           │
│                                                                      │
│  All of this is sent to Groq AI with a structured prompt:           │
│    "This selector broke. Here is the page HTML. Suggest             │
│     3-5 alternative selectors ranked by stability."                 │
│                                                                      │
│  Groq returns ranked candidates:                                    │
│    1. [data-testid="add-to-cart"]   confidence: 0.95               │
│    2. [aria-label="Add to Cart"]    confidence: 0.88               │
│    3. .product-cta-primary          confidence: 0.70               │
│                                                                      │
│  Each is validated on the live DOM. First match wins.              │
│  → Saved to store. Next run → Layer 1 (free forever).              │
│                                                                      │
│  IF all AI suggestions fail: test fails with full diagnostic.      │
└─────────────────────────────────────────────────────────────────────┘
```

---

### 6.3 How HealingInterceptor wraps every action

The key design is the **Decorator pattern**. `HealingInterceptor` wraps
`ActionUtils` and intercepts every call. Your page objects are untouched:

```
pages/HomePage.ts calls:
  this.actionUtils.click(searchBox, 'Search Box')

actionUtils is actually HealingInterceptor (injected by BasePage).
HealingInterceptor does:

  try {
    await ActionUtils.click(searchBox)     ← real click attempt
  } catch (error) {
    if (isLocatorError(error)) {
      const healed = await HealingEngine.heal(selector, error);
      if (healed) {
        await ActionUtils.click(healedLocator)  ← retry with healed selector
      }
    }
  }
```

This means **every single click, fill, hover, getText** across the entire
framework gets self-healing for free. You never write try/catch in tests.

---

### 6.4 What gets healed vs what doesn't

The interceptor only heals **locator errors**, not logic errors:

```typescript
// ✅ HEALED — locator timeout/not-found errors
"locator.click: Timeout ... waiting for locator('.add-to-cart')"
"locator resolved to 0 elements"
"locator resolved to hidden element"

// ❌ NOT HEALED — these are test logic failures, not broken selectors
"expect(received).toBe(expected)"    // assertion failure
"net::ERR_CONNECTION_REFUSED"        // network failure
"Cannot read property of null"       // code bug
```

---

### 6.5 The healing store — interface-driven design

Healed selectors are stored in `healing-store/healed-selectors.json`:

```json
{
  "entries": {
    "a3f9c1d2e4b5": {
      "originalSelector":  ".add-to-cart-btn",
      "healedSelector":    "[aria-label=\"Add to Cart\"]",
      "pageURLPattern":    "restaurantware.com/product",
      "healedBy":          "groq-ai",
      "confidence":        0.95,
      "usageCount":        7,
      "successCount":      7,
      "successRate":       1.0,
      "firstHealedAt":     "2024-01-15T10:23:15.000Z",
      "lastUsedAt":        "2024-01-22T09:11:05.000Z"
    }
  }
}
```

The storage is **interface-driven**. `HealingStore.ts` defines:

```typescript
// The contract — what any store must support
export interface ISelectorStore {
  get(originalSelector: string, pageURL: string): HealedSelectorEntry | null;
  save(entry: ...): void;
  recordUsage(originalSelector: string, pageURL: string, succeeded: boolean): void;
  getAll(): HealedSelectorEntry[];
  count(): number;
}

// The JSON implementation
export class JsonSelectorStore implements ISelectorStore { ... }
```

**To switch to a database in production**, implement the interface:

```typescript
// Future: PostgresSelectorStore.ts
export class PostgresSelectorStore implements ISelectorStore {
  constructor(private readonly connectionString: string) {}
  get(selector, url) { /* SELECT from postgres */ }
  save(entry)        { /* INSERT into postgres  */ }
  // ...
}

// HealingEngine.ts — change ONE line, nothing else changes:
const store = new PostgresSelectorStore(process.env.DATABASE_URL);
// was: new JsonSelectorStore()
```

---

### 6.6 Healing report — what to do with it

After a test run where healing occurred, a JSON report is attached to the
Playwright HTML report under the "Attachments" tab.

You can also print a full report any time:

```bash
npm run healing:report
```

Sample output:

```
═══════════════════════════════════════════════════════════════════════
  🩹 Self-Healing Framework — Selector Store Report
═══════════════════════════════════════════════════════════════════════
  Total healed selectors: 3

  📊 Summary
  ──────────────────────────────────────────────────
  Total usages        : 14
  Overall success rate: █████████░ 92.9%
    💾 Stored cache   : 0 selector(s)
    🔗 Fallback chain : 2 selector(s) (free)
    🤖 Groq AI        : 1 selector(s) (token cost)

  📋 Healed Selectors
  ──────────────────────────────────────────────────────────────────────
   1. .add-to-cart-btn          │ [aria-label="Add to Cart"]  │ 🤖 │  7x │ ██████ 100%
   2. .search-btn               │ button[type="submit"]       │ 🔗 │  5x │ █████░  80%
   3. .product-heading          │ h1.productView-title        │ 🔗 │  2x │ ██████ 100%

  📌 Recommended Actions
  ──────────────────────────────────────────────────────────────────────
  Selector healed 7x:
    Old: ".add-to-cart-btn"
    New: "[aria-label="Add to Cart"]"
    → Find ".add-to-cart-btn" in locators/*.ts and replace it permanently.
```

**The recommended action is important:** self-healing is a safety net, not a
permanent fix. When you see a selector healed repeatedly, update the source
locator in `locators/*.ts` to the healed version. Future tests will be faster
because Layer 1 (free lookup) never even needs to run.

---

### 6.7 Self-healing flow summary

```
Test run → action fails on locator
    │
    ▼
Layer 1: stored-healed check    → found + valid?    → USE IT ✅ (free)
    │ no
    ▼
Layer 2: DOM fallback chain     → any candidate works? → USE IT ✅ (free)
    │ no
    ▼
Layer 3: Groq AI suggestion     → any candidate works? → USE IT ✅ (1 API call)
    │ no
    ▼
Test FAILS with full diagnostic (selector, DOM, screenshot, Groq explanation)

After any success:
  → healedSelector saved to healing-store/healed-selectors.json
  → Next run: Layer 1 catches it instantly, zero cost
  → npm run healing:report shows what to fix permanently
```

---

## 7. AI test generation

### Generate tests from a feature description

```bash
npm run generate:tests
```

You are prompted to describe the feature:

```
Describe the feature you want to test:

Product search: Users can search for products by keyword.
Results page shows product cards with title and price.
Filtering by price range narrows the results.
Empty results message shown when nothing matches.

[press Enter twice]
```

The AI generates a complete `generated-tests/product-search.spec.ts`:

```typescript
// AUTO-GENERATED by AI QA Agent (Groq: llama-3.3-70b-versatile)
// Feature: Product Search
// Generated: 2024-01-15T10:23:15.000Z
// ⚠️  Review before committing.

import { test, expect } from '../../fixtures/testFixture';

test.describe('Product Search', () => {

  test.describe('Smoke', () => {
    test('valid search returns results', async ({ homePage, searchPage }) => {
      await homePage.search('plates');
      await searchPage.waitForResultsToLoad();
      const count = await searchPage.getResultCount();
      expect(count).toBeGreaterThan(0);
    });
  });

  test.describe('Regression', () => {
    test('results display title and price for each product', async ({ ... }) => { ... });
    test('invalid search shows no results message', async ({ ... }) => { ... });
  });

});
```

### What happens under the hood

```
Your description
      ↓
TestCaseGenerator.ts  → Groq generates test cases as JSON
      ↓
TestValidator.ts      → removes duplicates, catches AI mistakes
      ↓
TestPrioritizer.ts    → scores each test: risk + impact → execution order
      ↓
generated-tests/*.spec.ts  → written to disk, ready to run
```

### Run the generated tests

```bash
npx playwright test generated-tests/ --headed
```

Always review AI-generated tests before committing to CI. The AI writes
correct Playwright structure ~90% of the time but sometimes references
fixtures that don't exist yet or writes incomplete assertions.

---

## 8. Running tests

```bash
# Run all tests
npm test

# Run with visible browser
npm run test:headed

# Open Playwright's interactive UI explorer (best for learning)
npm run test:ui

# Run a specific file
npm run test:home
npm run test:search

# Run by test name (partial match)
npx playwright test -g "search"
npx playwright test -g "hero banner"

# Run on a specific browser
npx playwright test --project=chromium
npx playwright test --project=firefox

# Debug mode — step through line by line
npx playwright test --debug

# Generate a new test by recording clicks
npm run codegen

# View HTML report
npm run report

# View what selectors were healed
npm run healing:report

# Generate tests from feature description
npm run generate:tests
```

---

## 9. Reports and debugging

### HTML Report

```bash
npm run report
# Opens: http://localhost:9323
```

Shows: pass/fail status, duration, screenshots on failure, video recordings,
trace viewer links, and **self-healing JSON attachments** for any test where
healing was triggered.

### Trace Viewer — best debugging tool

When a test fails, a trace is saved automatically. Open it with:

```bash
npx playwright show-trace test-results/<test-folder>/trace.zip
```

The trace viewer shows:
- Every action with millisecond timestamps
- DOM snapshot **before and after** each action
- All network requests and responses
- Console logs from the browser
- A timeline scrubber to jump to any point

### Console logging

The `Logger.ts` utility prints coloured, timestamped output for every action:

```
[10:23:15.042] [HomePage]    INFO    Navigating to: /
[10:23:15.891] [HomePage]    INFO    ✓ Navigation complete.
[10:23:16.020] [HomePage]    INFO    Searching for: "plates"
[10:23:16.145] [ActionUtils] INFO    Filling "Search Box" with: "plates"
[10:23:16.890] [ActionUtils] INFO    ✓ Filled: Search Box
[10:23:17.150] [HealingEngine] WARN  🩹 SELF-HEALING TRIGGERED
[10:23:17.152] [HealingEngine] INFO  Layer 2: Trying 5 auto-generated candidates...
[10:23:17.310] [HealingEngine] INFO  ✅ LAYER 2 HEALED: "[aria-label='Add to Cart']"
```

---

## 10. Configuration reference

### `config/config.json`

```json
{
  "baseURL":  "https://www.restaurantware.com",
  "browser":  "chromium",
  "headless": false,
  "retries":  0,
  "workers":  2,

  "aiAgent": {
    "model":       "llama-3.3-70b-versatile",
    "maxTokens":   4096,
    "temperature": 0.2
  },

  "selfHealing": {
    "enabled":       true,
    "maxCandidates": 5,
    "retryAttempts": 3,
    "retryDelayMs":  500,
    "storeFile":     "healing-store/healed-selectors.json",

    "fallbackChain": {
      "enabled":    true,
      "strategies": ["stored-healed","data-testid","aria-role",
                     "aria-label","placeholder","css-id","text-content"]
    }
  }
}
```

### Environment variable overrides

```dotenv
# .env — these override config.json values at runtime

GROQ_API_KEY=your_key_here       # Required for AI healing (Layer 3) + test generation
GROQ_MODEL=llama-3.3-70b-versatile

BASE_URL=https://staging.example.com   # Override for staging runs
HEADLESS=true                          # Override for CI
RETRIES=2                              # Override retry count
HEALING_ENABLED=false                  # Disable healing for baseline measurement
```

---

## 11. Java → Playwright cheatsheet

| Java / Selenium | Playwright TypeScript |
|---|---|
| `driver.get(url)` | `await page.goto(url)` |
| `driver.getCurrentUrl()` | `page.url()` |
| `driver.getTitle()` | `await page.title()` |
| `driver.navigate().back()` | `await page.goBack()` |
| `driver.navigate().refresh()` | `await page.reload()` |
| `driver.findElement(By.css(".btn"))` | `page.locator('.btn')` ← lazy, never stale |
| `driver.findElements(by).size()` | `await locator.count()` |
| `element.click()` | `await locator.click()` ← auto-waits |
| `element.sendKeys("text")` | `await locator.fill('text')` |
| `element.sendKeys(Keys.ENTER)` | `await locator.press('Enter')` |
| `element.clear(); element.sendKeys()` | `await locator.fill('text')` — clears first |
| `element.getText()` | `await locator.innerText()` |
| `element.getAttribute("href")` | `await locator.getAttribute('href')` |
| `element.isDisplayed()` | `await locator.isVisible()` |
| `element.isEnabled()` | `await locator.isEnabled()` |
| `new Select(el).selectByVisibleText()` | `await locator.selectOption({ label: 'x' })` |
| `actions.moveToElement(el).perform()` | `await locator.hover()` |
| `actions.doubleClick(el).perform()` | `await locator.dblclick()` |
| `js.executeScript("arguments[0].click()", el)` | `await locator.evaluate(el => el.click())` |
| `wait.until(EC.visibilityOf(el))` | `await locator.waitFor({ state: 'visible' })` |
| `wait.until(EC.invisibilityOf(el))` | `await locator.waitFor({ state: 'hidden' })` |
| `wait.until(EC.urlContains("/x"))` | `await page.waitForURL(/x/)` |
| `Assert.assertEquals(a, b)` | `expect(a).toBe(b)` |
| `Assert.assertTrue(cond)` | `expect(cond).toBeTruthy()` |
| `Assert.assertFalse(cond)` | `expect(cond).toBeFalsy()` |
| `Assert.assertTrue(str.contains(sub))` | `expect(str).toContain(sub)` |
| `Assert.assertTrue(num >= min)` | `expect(num).toBeGreaterThanOrEqual(min)` |
| `@BeforeMethod` | `test.beforeEach()` or fixture setup |
| `@AfterMethod` | `test.afterEach()` or fixture teardown |
| `@BeforeClass` | `test.beforeAll()` |
| `@Test(dataProvider = "dp")` | `for (const item of data) { test(...) }` |
| `@Test(groups = {"smoke"})` | `test.describe('smoke', () => { ... })` |
| `Thread.sleep(2000)` ← bad | `await page.waitForTimeout(2000)` ← also bad |
| `ExtentReports` | Built-in HTML reporter |
| `Log4j2` | `utils/Logger.ts` |
| `RetryAnalyzer` (test-level) | `retries: 2` in `playwright.config.ts` |
| `RetryAnalyzer` (action-level) | `retryAction()` from `utils/RetryUtils.ts` |

---

## 👨‍💻 Author

Framework designed and maintained by **Anish Kumar** (Automation Lead).

Architecture mirrors the Java/Selenium/TestNG POM framework with
TypeScript idioms and AI-powered self-healing on top.

---

## 📜 License

Internal automation use only. All rights reserved.
