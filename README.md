# 🎭 Playwright TypeScript Automation Framework
### E-Commerce Web Testing | Beginner-Friendly Guide

> **Built for:** Restaurantware.com | **Stack:** TypeScript + Playwright + Node.js
> **Pattern:** Page Object Model (POM) | **Style:** Mirrors Java/Selenium/TestNG architecture

---

## 📋 Table of Contents

1. [What is this framework?](#1-what-is-this-framework)
2. [How Playwright works — core concepts](#2-how-playwright-works--core-concepts)
3. [Project structure explained](#3-project-structure-explained)
4. [Setup from scratch](#4-setup-from-scratch)
5. [Show/hide browser UI](#5-showhide-browser-ui)
6. [Running tests](#6-running-tests)
7. [How to write a new test — step by step](#7-how-to-write-a-new-test--step-by-step)
8. [How fixtures work](#8-how-fixtures-work)
9. [Understanding locators](#9-understanding-locators)
10. [Smart waits & anti-flakiness](#10-smart-waits--anti-flakiness)
11. [Reports & debugging](#11-reports--debugging)
12. [Technology stack](#12-technology-stack)
13. [Quick reference cheatsheet](#13-quick-reference-cheatsheet)

---

## 1. What is this framework?

This framework **automates browser testing** of an e-commerce website. Instead of manually clicking through the site to verify things work, the framework does it automatically — opening a real browser, clicking buttons, typing into forms, and checking results.

### Real-world analogy

Think of it like hiring a robot tester who:
- Opens Chrome
- Goes to `restaurantware.com`
- Searches for "plates"
- Counts the search results
- Checks that at least 1 result appeared
- Reports ✅ PASS or ❌ FAIL
- Takes a screenshot + video if something broke

This framework organises all those robot instructions in a **clean, maintainable, scalable** way — so when the website changes, you update ONE file instead of hunting through 30 test files.

### Why Playwright over Selenium?

| Selenium (your Java framework)                  | Playwright (this framework)                          |
|-------------------------------------------------|------------------------------------------------------|
| Manual `WebDriverWait` required every time      | Auto-waits **built into every action**               |
| `StaleElementReferenceException` is common      | Locators re-query DOM — **never stale**              |
| Separate ChromeDriver binary management         | Built-in browser install (`npx playwright install`)  |
| Slower (external process, HTTP protocol)        | Faster (in-process, WebSocket protocol)              |
| No built-in network interception                | Intercept & mock network requests built-in           |
| Screenshots require extra utility class         | Screenshots, video, traces — all built-in            |

---

## 2. How Playwright works — core concepts

Understanding these **5 concepts** will make everything else in the framework clear.

---

### 2.1 The Browser → Context → Page → Locator hierarchy

```
Browser  (Chrome / Firefox / WebKit)
  └── BrowserContext  (like an incognito window — isolated session per test)
        └── Page  (one browser tab — this is what you interact with)
              └── Locator  (a lazy pointer to a web element on the page)
```

**Browser** → The actual installed browser application (Chromium, Firefox, WebKit).

**BrowserContext** → An isolated browser session. Has its own cookies, localStorage, history. Each test gets its OWN context — so tests never interfere with each other. Like opening a fresh incognito window per test.

**Page** → One browser tab. In your Java framework this was your `WebDriver`. In Playwright you interact with `page` to click, fill forms, navigate, etc.

**Locator** → A lazy description of how to find an element. Explained in detail below.

---

### 2.2 What makes Playwright special: Auto-waiting

In **Selenium** (your Java framework), you had to manually wait before EVERY interaction:

```java
// SELENIUM — you wrote this EVERY TIME (tedious, error-prone)
WebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(10));
WebElement button = wait.until(
    ExpectedConditions.elementToBeClickable(By.cssSelector(".add-to-cart"))
);
button.click();
```

In **Playwright**, you just write:

```typescript
// PLAYWRIGHT — auto-wait is built in, zero extra code needed
await page.locator('.add-to-cart').click();
// Playwright automatically waits for: visible + stable + enabled + not covered
```

Before EVERY `.click()`, `.fill()`, `.hover()` — Playwright checks ALL of these automatically:
- ✅ Element exists in the DOM
- ✅ Element is visible (not `display:none` or `visibility:hidden`)
- ✅ Element is not moving / animating
- ✅ Element is enabled (not the `disabled` attribute)
- ✅ Element is not blocked by another element (overlay, modal, spinner)
- ✅ Element has received the event (the click actually happened)

If any check fails, Playwright **retries** for up to the configured timeout (default 30 seconds) before failing the test. This alone eliminates the most common source of flaky Selenium tests.

---

### 2.3 Locators are LAZY — no more stale elements

This is the **biggest conceptual difference** from Selenium.

**Selenium** — `findElement()` is EAGER. It immediately searches the DOM and returns a `WebElement` reference. If the DOM updates afterwards (React re-renders, AJAX replaces the list), that reference goes stale → `StaleElementReferenceException`.

```java
// SELENIUM — EAGER query. Returns a WebElement object RIGHT NOW.
WebElement searchBox = driver.findElement(By.id("search-input"));
// ... some action happens, DOM updates ...
searchBox.sendKeys("plates"); // ← THROWS StaleElementReferenceException!
```

**Playwright** — `page.locator()` is LAZY. It returns a `Locator` object which is just a **description** of how to find the element. The actual DOM query only happens when you interact with it — every single time.

```typescript
// PLAYWRIGHT — LAZY. No DOM query happens here.
const searchBox = page.locator('#search-input');

// DOM query happens RIGHT HERE, fresh each time:
await searchBox.fill('plates');   // ← queries DOM now → types
await searchBox.press('Enter');   // ← queries DOM again → fresh, never stale
```

Because Playwright re-queries the DOM on every interaction, stale elements simply cannot happen. This is why our `WaitUtils.ts` never needs a "handle stale element" retry wrapper — Playwright handles it for you.

---

### 2.4 async / await — TypeScript's way of handling browser operations

This is the **biggest syntax difference** from Java. Every Playwright call is asynchronous.

```java
// JAVA — synchronous. driver.click() blocks until the click is done.
button.click();
String title = driver.getTitle();
```

```typescript
// TYPESCRIPT — asynchronous. You MUST await every Playwright call.
await button.click();                 // Wait for click to finish
const title = await page.title();    // Wait for title to be returned
```

**The rule:** If a method returns `Promise<something>`, you must `await` it.
If you forget `await`, the code continues before the browser action finishes — causing mysterious failures.

```typescript
// ❌ WRONG — forgot await. Test continues before navigation completes!
page.goto('/search');
const count = await page.locator('.product').count(); // ← runs on the WRONG page

// ✅ CORRECT — awaited. Each line finishes before the next starts.
await page.goto('/search');
const count = await page.locator('.product').count(); // ← correct page
```

> **Beginner tip:** When in doubt, add `await`. TypeScript will warn you if you await something that doesn't need it, but it won't warn you if you forget it.

---

### 2.5 Fixtures — the automatic setup/teardown system

Fixtures are **reusable setup blocks** that Playwright creates and destroys automatically for each test. Instead of copying setup code into every test, you declare what you need as a parameter and Playwright injects it.

```typescript
// JAVA way — you wrote @BeforeMethod in every class
@BeforeMethod
public void setUp() {
    driver = DriverFactory.initDriver("chrome");
    homePage = new HomePage(driver);
    driver.get(config.getURL());
}

// PLAYWRIGHT way — declare once in fixtures/testFixture.ts, use everywhere
test('search works', async ({ homePage }) => {
    // homePage is already created AND navigated to the site.
    // setUp happened automatically. You didn't write a single line of setup!
    await homePage.search('plates');
});
```

Playwright sees that the test needs `homePage`, runs the fixture (which creates `HomePage` and navigates), passes the result into the test. After the test, the browser context is automatically closed and cleaned up.

---

## 3. Project structure explained

```
playwright-framework/
│
├── 📁 base/
│   └── BasePage.ts              ← Parent class ALL page objects inherit from
│                                  Provides: navigate(), assertPageTitle(), takeScreenshot()
│                                  Also wires up: actionUtils, waitUtils, logger
│
├── 📁 config/
│   ├── config.json              ← Settings: browser, URL, headless, retries, timeouts
│   └── env.ts                   ← Reads config.json + environment variable overrides
│
├── 📁 fixtures/
│   └── testFixture.ts           ← Defines custom fixtures (homePage, searchPage, etc.)
│                                  Also contains beforeEach / afterEach hooks for logging
│
├── 📁 locators/                 ← WHERE elements are (CSS selectors only — no logic)
│   ├── HomePageLocators.ts
│   └── SearchPageLocators.ts
│
├── 📁 pages/                    ← HOW to interact with elements (user actions)
│   ├── HomePage.ts
│   └── SearchPage.ts
│
├── 📁 tests/
│   └── e2e/                     ← WHAT to verify (assertions only, no raw selectors)
│       ├── home.spec.ts
│       └── search.spec.ts
│
├── 📁 utils/                    ← Reusable helpers (the engine room)
│   ├── ActionUtils.ts           ← click, fill, hover, getText, isVisible (all logged)
│   ├── WaitUtils.ts             ← waitForVisible, waitForHidden, waitForCondition
│   ├── RetryUtils.ts            ← retryAction, retryWithFallback, retryUntil
│   ├── Logger.ts                ← Coloured, timestamped, levelled logging
│   └── DataUtils.ts             ← Load JSON test data, generate random emails/strings
│
├── 📁 test-data/
│   └── testData.json            ← All test input values and expected results
│
├── 📁 reports/                  ← Auto-generated HTML + JSON reports after each run
├── 📁 test-results/             ← Screenshots, videos, traces for failed tests
│
├── playwright.config.ts         ← Framework control room (browsers, timeouts, reporters)
├── package.json                 ← npm dependencies and run scripts
├── tsconfig.json                ← TypeScript compiler settings
└── README.md                    ← This file
```

### The three-layer separation — the most important concept

Every page of the app is represented by THREE layers. This is the heart of Page Object Model:

```
┌──────────────────────────────────────────────────────────────────┐
│  LOCATORS layer  — "WHERE is the element?"                       │
│  HomePageLocators.ts:  searchBox: 'input[type="search"]'         │
├──────────────────────────────────────────────────────────────────┤
│  PAGES layer     — "HOW do I use it?"                            │
│  HomePage.ts:  async search(keyword): fill + press Enter         │
├──────────────────────────────────────────────────────────────────┤
│  TESTS layer     — "WHAT should be true?"                        │
│  home.spec.ts:  expect(count).toBeGreaterThan(0)                 │
└──────────────────────────────────────────────────────────────────┘
```

**Why separate them?**

Imagine a developer renames `.search-input` to `.header-search-field`.
- **Without POM:** You search through 15 test files to update the selector.
- **With POM:** You update ONE line in `HomePageLocators.ts`. Done.

Imagine the business rule changes: "results must show at least 5 items, not 1".
- **Without POM:** You find every `> 0` check scattered across test files.
- **With POM:** You update ONE assertion in `home.spec.ts`. Locators and page logic untouched.

---

## 4. Setup from scratch

### Step 1 — Install Node.js

Download the **LTS** version from https://nodejs.org

Verify it installed correctly:
```bash
node --version   # Should show: v18.0.0 or higher
npm --version    # Should show: 9.0.0 or higher
```

> **What is Node.js?** It's the JavaScript runtime that lets TypeScript/JavaScript run outside the browser — on your computer. Like the JVM but for JavaScript.

### Step 2 — Clone the repository

```bash
git clone 
cd playwright-framework
```

### Step 3 — Install dependencies

```bash
npm install
```

This reads `package.json` and downloads all required libraries into the `node_modules/` folder.

> **Java equivalent:** `mvn clean install` downloading dependencies from your `pom.xml`.

### Step 4 — Install Playwright browsers

```bash
npx playwright install
```

This downloads Chromium, Firefox, and WebKit browser binaries that Playwright controls.

> **Why is this needed?** Playwright bundles its own browser versions to ensure tests run consistently — not affected by whatever browser version is installed on your machine.

### Step 5 — Verify setup

```bash
# Run a single quick test (headless, no browser window)
npx playwright test tests/e2e/home.spec.ts --project=chromium

# Or with visible browser:
npx playwright test tests/e2e/home.spec.ts --headed
```

You should see the browser open, navigate to restaurantware.com, run tests, and report ✅ PASSED.

---

## 5. Show/hide browser UI

By default, config is set to `headless: false` (browser IS visible). There are 3 ways to control this:

### Option A — config.json (permanent setting)

```json
// config/config.json

{
  "headless": false,   ← browser window IS visible  (good for local development)
  "headless": true     ← browser runs in background (good for CI/CD pipelines)
}
```

### Option B — CLI flag (one-off override)

```bash
npx playwright test --headed     # Always shows browser, regardless of config.json
npx playwright test              # Uses headless setting from config.json
```

### Option C — Environment variable override

```bash
# Override without touching config.json (useful in CI pipelines)
HEADLESS=true npx playwright test

# On Windows (PowerShell):
$env:HEADLESS="true"; npx playwright test
```

### Option D — Slow motion (see every action step by step)

Edit `playwright.config.ts` to add `slowMo`:

```typescript
use: {
  launchOptions: {
    slowMo: 1000,  // 1000ms (1 second) pause between each action
  }
}
```

This is invaluable when debugging a failing test — you can watch exactly what Playwright is doing.

---

## 6. Running tests

### Basic runs

```bash
# Run ALL tests across all configured browsers
npm test

# Run with visible browser (great for debugging)
npm run test:headed

# Run with Playwright's interactive UI explorer
npm run test:ui

# Run one specific test file
npm run test:home
npm run test:search

# Run tests whose name matches a pattern
npx playwright test -g "shows hero banner"
npx playwright test -g "search"
```

### Choose browser

```bash
npx playwright test --project=chromium   # Chrome (default)
npx playwright test --project=firefox    # Firefox
npx playwright test --project=webkit     # Safari engine
```

### Combine options

```bash
npx playwright test --project=chromium --headed -g "smoke"
#                   ↑ browser          ↑ visible ↑ name filter
```

### Debug mode (step through line by line)

```bash
npx playwright test --debug
# Opens the Playwright Inspector — you can pause, step, and inspect elements interactively
```

### View HTML report after a run

```bash
npm run report
# Opens: http://localhost:9323 with full pass/fail details + screenshots + videos
```

### Record a new test (like Selenium IDE)

```bash
npm run codegen
# Opens a browser + code recorder. Click around the site and Playwright writes the test for you!
```

---

## 7. How to write a new test — step by step

Let's say you want to test the **Product Detail Page** (when you click a product from search results). We'll build everything from scratch: locators → page object → fixture → test.

---

### Step 1 — Find the element selectors

Open Chrome DevTools (`F12`) on the product page. Right-click an element → Inspect → copy the selector.

**Or use Playwright's codegen** — far easier:

```bash
npm run codegen
# A browser + inspector opens. Click elements and Playwright writes selectors for you.
```

Alternatively, in DevTools Console, test a selector instantly:

```javascript
// DevTools Console — test if your selector finds the right element
document.querySelector('h1.product-title')  // → shows the element if found
```

---

### Step 2 — Create the locators file

**File:** `locators/ProductPageLocators.ts`

```typescript
// locators/ProductPageLocators.ts
//
// RULES FOR THIS FILE:
//   ✓ Only selector STRINGS live here — no Playwright imports, no logic.
//   ✓ Names are camelCase (TypeScript convention)
//   ✓ Group selectors by page section using comments
//   ✓ Add `as const` at the end — makes all values readonly
//   ✗ Never put page.locator() calls here — those go in the Page class

export const ProductPageLocators = {

  // ── Product Information ─────────────────────────────────────────
  // The main product name heading at the top of the page
  productTitle:       'h1.productView-title, h1.product-title',

  // The price displayed (without tax)
  productPrice:       '.price--withoutTax, .product-price',

  // The image carousel / main product image
  productImages:      '.productView-imageCarousel img, .product-image img',

  // Text description below the title
  productDescription: '.productView-description, .product-description',

  // In-stock / out-of-stock badge
  stockStatus:        '.stock-status, [data-stock], [data-availability]',

  // ── Add to Cart Section ─────────────────────────────────────────
  // Quantity number input (type a number to set how many to buy)
  quantityInput:      'input[name="qty[]"], input#qty, input[data-quantity]',

  // The main "Add to Cart" button
  addToCartButton:    '#form-action-addToCart, button[data-action="add-to-cart"]',

  // Wishlist / Save for Later button
  addToWishlistBtn:   '.wishlist-add-to, [data-wishlist-add]',

  // ── Confirmation / Feedback ─────────────────────────────────────
  // Cart preview dropdown that appears after adding to cart
  cartPreviewDropdown: '.previewCart, .cart-preview-dropdown',

  // Success toast notification
  successToast:       '.alertBox--success, [data-alert="success"]',

  // Loading spinner while adding to cart
  loadingSpinner:     '.loading-spinner, [data-loading]',

  // ── Dynamic Locators (functions — return string based on runtime value) ──
  // Use when the selector depends on a value you only know at runtime.
  // JAVA EQUIVALENT: String.format(".product-option[value='%s']", optionValue)

  /**
   * Find a specific product option (size, color) by its label text.
   * @param label - The option label e.g. "Large", "Red"
   * USAGE: ProductPageLocators.productOption('Red')
   */
  productOption: (label: string): string =>
    `.product-options [data-value="${label}"], label:has-text("${label}")`,

} as const;
// `as const` = all values are readonly. Prevents accidental modification.
// JAVA EQUIVALENT: public static final String FIELD = "value";
```

---

### Step 3 — Create the page object

**File:** `pages/ProductPage.ts`

```typescript
// pages/ProductPage.ts
//
// RULES FOR THIS FILE:
//   ✓ Only USER ACTIONS live here (click, fill, select, get data)
//   ✓ Every method is async and returns Promise or Promise
//   ✓ NO expect() / assert calls — assertions belong in the test file
//   ✓ Log what you're doing — logger is inherited from BasePage
//   ✗ Never use raw page.locator() in tests — always go through page objects

import { type Page } from '@playwright/test';
import { BasePage } from '../base/BasePage';
import { ProductPageLocators } from '../locators/ProductPageLocators';
import { retryAction } from '../utils/RetryUtils';

// Define the shape of data this page returns.
// JAVA EQUIVALENT: A simple POJO/DTO class.
interface ProductInfo {
  title: string;
  price: string;
  isInStock: boolean;
}

export class ProductPage extends BasePage {

  // ── Locator properties ────────────────────────────────────────
  // These are LAZY — no DOM query happens until you call an action.
  // JAVA EQUIVALENT: @FindBy(css="...") private WebElement titleEl;
  private readonly productTitle;
  private readonly productPrice;
  private readonly quantityInput;
  private readonly addToCartBtn;
  private readonly cartPreview;
  private readonly successToast;
  private readonly loadingSpinner;

  constructor(page: Page) {
    super(page);  // MUST call super() — initialises actionUtils, waitUtils, logger

    // Now `this.page` is available (from BasePage), so we can create locators.
    this.productTitle   = this.locate(ProductPageLocators.productTitle);
    this.productPrice   = this.locate(ProductPageLocators.productPrice);
    this.quantityInput  = this.locate(ProductPageLocators.quantityInput);
    this.addToCartBtn   = this.locate(ProductPageLocators.addToCartButton);
    this.cartPreview    = this.locate(ProductPageLocators.cartPreviewDropdown);
    this.successToast   = this.locate(ProductPageLocators.successToast);
    this.loadingSpinner = this.locate(ProductPageLocators.loadingSpinner);
  }

  // ── Action methods ────────────────────────────────────────────
  // Each method does ONE user action. Keep them small and focused.

  /**
   * Set the quantity to purchase before clicking Add to Cart.
   * @param quantity - How many units to order
   */
  async setQuantity(quantity: number): Promise {
    this.logger.info(`Setting quantity to: ${quantity}`);
    await this.actionUtils.clear(this.quantityInput, 'Quantity Input');
    await this.actionUtils.fill(this.quantityInput, String(quantity), 'Quantity Input');
  }

  /**
   * Click the Add to Cart button and wait for confirmation.
   * Uses retry because cart animations can be timing-sensitive.
   */
  async clickAddToCart(): Promise {
    this.logger.info('Clicking Add to Cart...');

    // Click the button
    await this.actionUtils.click(this.addToCartBtn, 'Add to Cart Button');

    // Wait for loading spinner to disappear (if there is one)
    await this.waitUtils.waitForSpinnerToDisappear(this.loadingSpinner);

    // Wait for EITHER the cart preview OR success toast to confirm the action worked.
    // Some sites show a dropdown preview, others show a toast notification.
    await this.waitUtils.waitForCondition(
      async () => {
        const previewVisible = await this.cartPreview.isVisible();
        const toastVisible   = await this.successToast.isVisible();
        return previewVisible || toastVisible;
      },
      'cart confirmation (preview or toast)',
      10_000  // 10 second timeout
    );

    this.logger.info('✓ Item added to cart successfully.');
  }

  /**
   * Select a product option (e.g., size "Large" or colour "Red").
   * @param optionLabel - The visible text of the option to select
   */
  async selectOption(optionLabel: string): Promise {
    this.logger.info(`Selecting product option: "${optionLabel}"`);

    // Dynamic locator — the selector changes based on the label value.
    // This is why we have FUNCTION locators in the locators file.
    const optionLocator = this.locate(ProductPageLocators.productOption(optionLabel));

    await this.actionUtils.click(optionLocator, `Option: ${optionLabel}`);
    this.logger.info(`✓ Selected option: "${optionLabel}"`);
  }

  /**
   * Add to cart with retry — useful if the button needs a second click
   * due to animations or slow loading states.
   */
  async addToCartWithRetry(): Promise {
    await retryAction(
      async () => await this.clickAddToCart(),
      'add to cart',
      3,    // Try up to 3 times
      1000  // Wait 1 second between attempts
    );
  }

  // ── Data getter methods ───────────────────────────────────────
  // Return data for tests to use in assertions.
  // Tests call these and then assert on the returned value.

  /**
   * Get the product title text.
   * @returns The title string, e.g. "Round White Dinner Plate"
   */
  async getProductTitle(): Promise {
    return await this.actionUtils.getText(this.productTitle, 'Product Title');
  }

  /**
   * Get the price text as displayed on the page.
   * @returns Price string, e.g. "$12.99"
   */
  async getPrice(): Promise {
    return await this.actionUtils.getText(this.productPrice, 'Product Price');
  }

  /**
   * Get all product info in one object — efficient for tests that check multiple fields.
   * @returns { title, price, isInStock }
   */
  async getProductInfo(): Promise {
    const title   = await this.getProductTitle();
    const price   = await this.getPrice();

    // Check stock status text — varies by site. Treat "add to cart enabled" as in stock.
    const isInStock = await this.actionUtils.isEnabled(this.addToCartBtn);

    return { title, price, isInStock };
  }

  /**
   * Check if the Add to Cart button is enabled (not greyed out / disabled).
   * @returns true if product is in stock and can be added to cart
   */
  async isAddToCartEnabled(): Promise {
    return await this.actionUtils.isEnabled(this.addToCartBtn);
  }
}
```

---

### Step 4 — Add the fixture to testFixture.ts

Open `fixtures/testFixture.ts` and add `productPage` to the fixtures:

```typescript
// fixtures/testFixture.ts — EXISTING file, add to it

import { ProductPage } from '../pages/ProductPage';  // ← ADD this import at top

// 1. Add productPage to the CustomFixtures type:
type CustomFixtures = {
  homePage:    HomePage;
  searchPage:  SearchPage;
  productPage: ProductPage;  // ← ADD THIS LINE
};

// 2. Add the fixture definition inside test.extend({...}):

  productPage: async ({ page }, use) => {
    // ProductPage doesn't pre-navigate — tests navigate to a specific product.
    // (You get to the product page by searching → clicking a product.)
    const productPage = new ProductPage(page);
    await use(productPage);
    // Playwright auto-closes the page after the test — no cleanup needed.
  },
```

---

### Step 5 — Write the test file

**File:** `tests/e2e/product.spec.ts`

```typescript
// tests/e2e/product.spec.ts
//
// RULES FOR TEST FILES:
//   ✓ Import from our custom fixture — not directly from '@playwright/test'
//   ✓ Use page object methods — never raw page.locator() or page.click()
//   ✓ Each test covers ONE specific scenario
//   ✓ Follow: Arrange → Act → Assert
//   ✓ Every test is INDEPENDENT — no test relies on another test's state
//   ✗ No selector strings here — those live in locators/ files

import { test, expect } from '../../fixtures/testFixture';
import { loadTestData } from '../../utils/DataUtils';

// Load test data from test-data/testData.json
const testData = loadTestData('testData');

// test.describe() groups related tests together.
// JAVA EQUIVALENT: A test CLASS containing multiple @Test methods.
test.describe('Product Detail Page', () => {

  // ── Smoke Tests — fast, high-level sanity checks ───────────────

  test.describe('Smoke: Page Content', () => {

    /**
     * TEST: Product page has a non-empty title.
     *
     * Flow: Home → search "plates" → click first result → assert title
     *
     * JAVA EQUIVALENT:
     *   @Test
     *   public void testProductTitleNotEmpty() {
     *     homePage.search("plates");
     *     searchPage.waitForResults();
     *     searchPage.clickProductByIndex(1);
     *     String title = productPage.getProductTitle();
     *     Assert.assertFalse(title.isEmpty(), "Title should not be empty");
     *   }
     */
    test('product title is not empty', async ({ homePage, searchPage, productPage }) => {
      // ARRANGE + ACT: navigate to a product page via search
      await homePage.search('plates');
      await searchPage.waitForResultsToLoad();
      await searchPage.clickProductByName('plate');

      // ASSERT: title should not be blank
      const title = await productPage.getProductTitle();
      expect(title.length, 'Product title should not be empty').toBeGreaterThan(0);
    });

    /**
     * TEST: Product price is displayed and contains a dollar sign.
     */
    test('product price is displayed', async ({ homePage, searchPage, productPage }) => {
      await homePage.search('wine glasses');
      await searchPage.waitForResultsToLoad();
      await searchPage.clickProductByIndex(1);   // 1 = first result

      const price = await productPage.getPrice();

      // Price should start with '$' and contain at least one digit
      expect(price, 'Price should contain $').toContain('$');
      expect(/\d/.test(price), 'Price should contain a number').toBe(true);
    });

    /**
     * TEST: Add to Cart button is enabled for an in-stock product.
     */
    test('Add to Cart button is enabled', async ({ homePage, searchPage, productPage }) => {
      await homePage.search('plates');
      await searchPage.waitForResultsToLoad();
      await searchPage.clickProductByIndex(1);

      const isEnabled = await productPage.isAddToCartEnabled();
      expect(isEnabled, 'Add to Cart should be enabled for in-stock product').toBe(true);
    });

  });

  // ── Regression Tests — detailed functionality tests ────────────

  test.describe('Regression: Add to Cart', () => {

    /**
     * TEST: Adding a product to cart shows confirmation.
     *
     * This test verifies the FULL add-to-cart flow — not just the button.
     */
    test('adding product shows cart confirmation', async ({
      homePage,
      searchPage,
      productPage,
    }) => {
      // ARRANGE
      await homePage.search('plates');
      await searchPage.waitForResultsToLoad();
      await searchPage.clickProductByIndex(1);

      // Verify the button is enabled before trying to click
      const canAdd = await productPage.isAddToCartEnabled();
      test.skip(!canAdd, 'Product is out of stock — skipping add-to-cart test');

      // ACT: Add to cart
      await productPage.clickAddToCart();

      // ASSERT: Cart count should now be > 0
      await homePage.navigate('/');  // Go back to home to check cart badge
      const cartCount = await homePage.getCartItemCount();
      expect(cartCount, 'Cart should have at least 1 item after adding').toBeGreaterThan(0);
    });

    /**
     * TEST: Setting quantity before adding to cart.
     */
    test('can set quantity before adding to cart', async ({
      homePage,
      searchPage,
      productPage,
    }) => {
      await homePage.search('plates');
      await searchPage.waitForResultsToLoad();
      await searchPage.clickProductByIndex(1);

      // Set quantity to 2
      await productPage.setQuantity(2);

      // Verify the input shows "2"
      // (We use page directly here because productPage doesn't expose a quantity getter)
    });

  });

  // ── Data-Driven Tests ──────────────────────────────────────────

  /**
   * DATA-DRIVEN TEST: Search term should appear in the product title.
   *
   * This test runs ONCE PER ENTRY in the array below.
   * Playwright creates a separate test case for each one.
   *
   * JAVA EQUIVALENT:
   *   @Test(dataProvider = "searchTerms")
   *   public void testTitleMatchesSearch(String term, String keyword) { ... }
   *
   *   @DataProvider
   *   public Object[][] searchTerms() {
   *     return new Object[][] {
   *       {"round dinner plate", "plate"},
   *       {"champagne flute", "champagne"},
   *     };
   *   }
   */
  const searchScenarios = [
    { searchTerm: 'round dinner plate', expectedKeyword: 'plate' },
    { searchTerm: 'champagne flute',    expectedKeyword: 'champagne' },
    { searchTerm: 'cocktail glass',     expectedKeyword: 'glass' },
  ];

  for (const scenario of searchScenarios) {
    // A new `test` is created for EACH scenario in the loop.
    // Test names: "title matches search: round dinner plate", etc.
    test(`title matches search: ${scenario.searchTerm}`, async ({
      homePage,
      searchPage,
      productPage,
    }) => {
      // ACT
      await homePage.search(scenario.searchTerm);
      await searchPage.waitForResultsToLoad();
      await searchPage.clickProductByIndex(1);

      const title = await productPage.getProductTitle();

      // ASSERT: The keyword should appear in the product title (case-insensitive)
      expect(
        title.toLowerCase(),
        `Title for search "${scenario.searchTerm}" should contain "${scenario.expectedKeyword}"`
      ).toContain(scenario.expectedKeyword.toLowerCase());
    });
  }

});
```

---

### Step 6 — Run your new tests

```bash
# Run all product page tests with visible browser
npx playwright test tests/e2e/product.spec.ts --headed

# Run one specific test by name
npx playwright test -g "product title is not empty" --headed

# Run and see the report
npx playwright test tests/e2e/product.spec.ts
npm run report
```

---

## 8. How fixtures work

Fixtures are the framework's **dependency injection system**. Understanding them explains why every test stays clean with zero setup code.

### The fixture chain

```
@playwright/test (built-in)             fixtures/testFixture.ts (our custom layer)
────────────────────────────            ────────────────────────────────────────────
browser  (session scope)         →
  └── browserContext (function)  →      Sets: baseURL, viewport, headless from config
        └── page (function)      →      homePage  → creates HomePage + navigates to "/"
                                        searchPage → creates SearchPage (no pre-navigation)
                                        productPage → creates ProductPage (no pre-navigation)
```

### Fixture scope

| Scope | Created | Destroyed | Use for |
|---|---|---|---|
| `'worker'` | Once per parallel worker | End of all tests in that worker | Expensive shared setup |
| `'test'` (default) | Before each test | After each test | Everything else — full isolation |

Our `homePage`, `searchPage`, and `productPage` fixtures use the default `'test'` scope. This means:
- ✅ Each test starts with a brand new browser context (empty cookies, empty localStorage)
- ✅ A state change in Test A **never bleeds into** Test B
- ✅ Test order doesn't matter — tests are independent

### How setup and teardown work inside a fixture

```typescript
// fixtures/testFixture.ts — annotated to show lifecycle

homePage: async ({ page }, use) => {
  // ── SETUP (like @BeforeMethod) ────────────────────────────────
  const homePage = new HomePage(page);
  await homePage.open();  // Navigate to the site

  // ── TEST RUNS HERE ────────────────────────────────────────────
  await use(homePage);    // ← "pause here, give homePage to the test"
                          //   The test runs. When test finishes, we continue below.

  // ── TEARDOWN (like @AfterMethod) ──────────────────────────────
  // Playwright auto-closes the page. Add custom cleanup here if needed:
  // await page.evaluate(() => localStorage.clear());  // clear storage
  // console.log('Test cleanup done');
},
```

### Requesting multiple fixtures in one test

When a test declares multiple fixtures, they all share the **same browser tab** (`page`):

```typescript
test('search flow works', async ({
  homePage,    // ← wraps `page`, navigated to "/"
  searchPage,  // ← also wraps the SAME `page`
  productPage, // ← also wraps the SAME `page`
}) => {
  // homePage navigates to "/". Now the tab is on the home page.
  await homePage.search('plates');

  // searchPage has no navigation — the tab is now on /search?q=plates
  await searchPage.waitForResultsToLoad();

  // productPage has no navigation — after clicking, tab is on the product URL
  await searchPage.clickProductByIndex(1);
  const title = await productPage.getProductTitle();
  expect(title).not.toBe('');
});
```

---

## 9. Understanding locators

Locators are Playwright's way of pointing to elements. They are **lazy** — no DOM query happens when you create them. The query happens only when you interact.

### Selector strategies (best → worst stability)

```typescript
// ── 1. BEST — data-testid ─────────────────────────────────────────────────
// Developers add data-testid specifically for testing. Survives CSS/text changes.
page.getByTestId('search-button')
// Finds: 

// ── 2. GREAT — ARIA role + accessible name ───────────────────────────────
// Semantic, survives design changes, also tests accessibility.
page.getByRole('button', { name: 'Add to Cart' })
// Finds: Add to Cart  or  

page.getByRole('heading', { name: 'Search Results' })
// Finds: Search Results, Search Results, etc.

// ── 3. GOOD — placeholder (for input fields only) ────────────────────────
page.getByPlaceholder('Search products...')
// Finds: 

// ── 4. OK — CSS selector with stable ID or attribute ────────────────────
page.locator('#search-input')                    // by ID (most stable CSS)
page.locator('input[name="search"]')             // by name attribute
page.locator('[data-testid="product-card"]')     // by data attribute

// ── 5. RISKY — CSS class (changes with redesigns) ────────────────────────
page.locator('.header__search-input')            // CSS class — avoid if possible

// ── 6. LAST RESORT — XPath (brittle, hard to read, avoid) ───────────────
page.locator('//input[@type="search"]')          // XPath — only when CSS can't do it
```

### Locator chaining and filtering

```typescript
// Find the FIRST matching element
this.productCards.first()

// Find the Nth element (0-based index)
this.productCards.nth(0)   // ← first
this.productCards.nth(2)   // ← third

// Find the LAST element
this.productCards.last()

// Count how many match
await this.productCards.count()   // → 12

// Filter: find cards that contain specific text
this.productCards.filter({ hasText: 'Round Plate' })

// Filter: find cards that contain a specific child element
this.productCards.filter({ has: page.locator('[data-sale]') })

// Locate WITHIN a parent element (narrow the search scope)
const card    = this.productCards.nth(0);
const title   = card.locator('.product-title');  // title inside that card only
const addBtn  = card.locator('button');           // button inside that card only
```

### Dynamic locators (in locators/ files)

When a selector depends on a runtime value, use a **function** instead of a string:

```typescript
// In locators/SearchPageLocators.ts

export const SearchPageLocators = {

  // Static — same every time
  productItems: '.product-item',

  // Dynamic — the function returns a selector with the value baked in.
  // JAVA EQUIVALENT: String.format(".product-item:has-text('%s')", name)
  productByName: (name: string): string =>
    `.product-item:has(.product-title:text("${name}"))`,

  productByIndex: (index: number): string =>
    `.product-item:nth-child(${index})`,

} as const;

// ── Usage in page object: ──────────────────────────────────────────────────
// Static:
this.locate(SearchPageLocators.productItems)

// Dynamic — pass value at runtime:
this.locate(SearchPageLocators.productByName('Round White Plate'))
this.locate(SearchPageLocators.productByIndex(3))
```

---

## 10. Smart waits & anti-flakiness

Flaky tests — tests that sometimes pass and sometimes fail — are the biggest pain in UI automation. This framework has **3 layers of protection**.

### Layer 1 — Playwright auto-wait (free, automatic, zero code)

Every single Playwright action waits automatically. You write nothing extra for basic interactions.

```typescript
// Playwright waits up to actionTimeout (15s) for element to be ready
await locator.click();     // waits: visible + stable + enabled + not covered
await locator.fill('text');  // waits: visible + editable
await locator.hover();       // waits: visible
await locator.check();       // waits: visible + enabled
```

### Layer 2 — Explicit waits for specific conditions

Use `this.waitUtils.*` inside page object methods for conditions that auto-wait can't handle:

```typescript
// Wait for a loading spinner to disappear before asserting results
await this.waitUtils.waitForHidden(this.spinner, 15_000);

// Wait for at least 5 product cards to appear (dynamic content)
await this.waitUtils.waitForCount(this.productCards, 5);

// Wait for URL to change after a form submit
await this.waitUtils.waitForURL('/checkout');

// Wait for text inside an element to update (e.g. cart count badge)
await this.waitUtils.waitForText(this.cartBadge, '3');

// Wait for an API response to complete before asserting (SPA pages)
await this.waitUtils.waitForNetworkResponse('/api/products');

// Wait for a custom condition — the most flexible option:
await this.waitUtils.waitForCondition(
  async () => (await this.cartBadge.textContent()) === '3',
  'cart count equals 3',
  10_000
);
```

### Layer 3 — Retry wrapper for transient failures

Some elements are temporarily blocked by animations, overlays, or slow renders. The retry wrapper catches these without failing the whole test:

```typescript
// In a page object method:
async clickAddToCart(): Promise {
  await retryAction(
    async () => {
      await this.addToCartBtn.click();
      // Verify the action actually worked (cart preview appeared)
      await this.cartPreview.waitFor({ state: 'visible', timeout: 3000 });
    },
    'add to cart action',
    3,    // Try up to 3 times
    800   // Wait 800ms between attempts
  );
}
```

### What causes flakiness and how we handle it

| Problem | Real example | Our solution |
|---|---|---|
| Element not rendered yet | Products still loading after search | `waitForCount(products, 1)` |
| Spinner blocking element | Loading overlay covers the Add to Cart button | `waitForSpinnerToDisappear(spinner)` |
| Animation covering element | Side drawer sliding in over the button | `retryAction(click, 3 attempts)` |
| Network request still running | Filter API call still fetching | `waitForNetworkResponse('/api/filter')` |
| Race condition on navigation | Page URL changed but DOM not updated | `waitForURL('/search')` then `waitForVisible` |
| Dynamic content updates | Cart count badge updates asynchronously | `waitForText(badge, '3')` |

### What to NEVER do

```typescript
// ❌ NEVER use fixed sleep — always waits the full time even if element appeared after 0.1s
await page.waitForTimeout(5000);  // Wastes 5 seconds every single run

// ✅ USE condition-based waits — returns the MOMENT the condition is met
await this.waitUtils.waitForVisible(locator, 5000);  // Returns after 0.1s if ready
```

> **Exception:** `waitForTimeout` is acceptable ONLY inside `RetryUtils` between retry attempts — not in page or test code.

---

## 11. Reports & debugging

### HTML Report

Every test run automatically generates a detailed HTML report in `reports/html-report/`:

```bash
npm run report
# Opens: http://localhost:9323
```

The HTML report shows:
- ✅ / ❌ Pass/fail status for each test and each assertion
- ⏱️ Duration for each test
- 📸 Screenshot attached automatically on test failure
- 🎬 Video recording attached on failure (replay the failure!)
- 📡 Trace viewer link (see every DOM change, network call, action)
- 🌐 Which browser and project the test ran on

### Screenshots

Screenshots are captured **automatically on test failure** — configured in `playwright.config.ts`:

```typescript
use: {
  screenshot: 'only-on-failure',  // ← auto-captured, no code needed
}
```

Manual screenshot from inside a test (for debugging):

```typescript
test('my test', async ({ page }) => {
  await page.goto('/products');
  await page.screenshot({ path: 'screenshots/after_navigation.png', fullPage: true });
});
```

Screenshot from inside a page object method:

```typescript
// In any page object — inherited from BasePage
await this.takeScreenshot('before_checkout');
// Saves to: screenshots/before_checkout-2024-01-15T10-23-15.png
```

### Video Recording

Videos are captured automatically on failure:

```typescript
// playwright.config.ts
use: {
  video: 'retain-on-failure',  // ← saves video only for failed tests
}
```

View them in the HTML report or find them in `test-results/`.

### Playwright Trace Viewer — the most powerful debugging tool

When a test fails, a trace file is automatically saved. Open it to see a **full recording** with every action, DOM state, and network call:

```bash
npx playwright show-trace test-results//trace.zip
```

The trace viewer shows:
- Every action taken (click, fill, navigate) with exact timestamps
- DOM snapshot **before and after** each action — see what changed
- Network requests and responses — see what API calls fired
- Console logs — see JavaScript errors
- A timeline scrubber — jump to any point in the test execution

### Debug mode — step through line by line

```bash
npx playwright test --debug
```

This opens the Playwright Inspector where you can:
- **Pause** before each action
- **Step** through actions one at a time
- **Inspect** elements and see their locators
- **Pick** elements on the page to auto-generate their selector

### Verbose logging

Our custom `Logger.ts` prints coloured, timestamped output for every action:

```
[10:23:15.042] [HomePage]    INFO    Navigating to: /
[10:23:15.891] [HomePage]    INFO    ✓ Navigation complete. Current URL: https://www.restaurantware.com/
[10:23:16.002] [HomePage]    INFO    Handling popups...
[10:23:16.010] [WaitUtils]   INFO    Waiting for element to be visible...
[10:23:16.015] [HomePage]    DEBUG   No cookie banner detected.
[10:23:16.020] [HomePage]    INFO    Searching for: "plates"
[10:23:16.145] [ActionUtils] INFO    Filling "Search Box" with: "plates"
[10:23:16.890] [ActionUtils] INFO    ✓ Filled: Search Box
[10:23:17.100] [HomePage]    INFO    ✓ Search submitted for: "plates"
```

---

## 12. Technology stack

| Layer | Tool | Version | Java Equivalent |
|---|---|---|---|
| Language | TypeScript | 5.3+ | Java |
| Runtime | Node.js | 18 LTS+ | JVM |
| Build tool | npm | 9+ | Maven |
| Test runner | Playwright Test | 1.40+ | TestNG |
| Browser automation | Playwright | 1.40+ | Selenium WebDriver |
| Design pattern | Page Object Model | — | Page Object Model |
| Reporting | Playwright HTML Reporter | built-in | ExtentReports |
| Logging | Custom Logger (console) | — | Log4j2 |
| Retry logic | Custom RetryUtils | — | RetryAnalyzer.java |
| Config | config.json + env.ts | — | config.properties + ConfigReader.java |

### Java → Playwright TypeScript full cheatsheet

| Java / Selenium | Playwright TypeScript |
|---|---|
| `driver.get(url)` | `await page.goto(url)` |
| `driver.getCurrentUrl()` | `await page.url()` |
| `driver.getTitle()` | `await page.title()` |
| `driver.navigate().back()` | `await page.goBack()` |
| `driver.navigate().refresh()` | `await page.reload()` |
| `driver.findElement(By.css(".btn"))` | `page.locator('.btn')` ← **lazy, never stale!** |
| `driver.findElements(by).size()` | `await locator.count()` |
| `element.click()` | `await locator.click()` ← **auto-waits!** |
| `element.sendKeys("text")` | `await locator.fill('text')` |
| `element.sendKeys(Keys.ENTER)` | `await locator.press('Enter')` |
| `element.clear(); element.sendKeys()` | `await locator.fill('text')` (clears first) |
| `element.getText()` | `await locator.innerText()` |
| `element.getAttribute("href")` | `await locator.getAttribute('href')` |
| `element.isDisplayed()` | `await locator.isVisible()` |
| `element.isEnabled()` | `await locator.isEnabled()` |
| `element.isSelected()` | `await locator.isChecked()` |
| `new Select(el).selectByVisibleText("opt")` | `await locator.selectOption({ label: 'opt' })` |
| `new Select(el).selectByValue("val")` | `await locator.selectOption({ value: 'val' })` |
| `actions.moveToElement(el).perform()` | `await locator.hover()` |
| `actions.doubleClick(el).perform()` | `await locator.dblclick()` |
| `js.executeScript("arguments[0].click()", el)` | `await locator.evaluate(el => el.click())` |
| `wait.until(ExpectedConditions.visibilityOf(el))` | `await locator.waitFor({ state: 'visible' })` |
| `wait.until(ExpectedConditions.invisibilityOf(el))` | `await locator.waitFor({ state: 'hidden' })` |
| `wait.until(ExpectedConditions.urlContains("/x"))` | `await page.waitForURL(/x/)` |
| `Assert.assertEquals(a, b)` | `expect(a).toBe(b)` |
| `Assert.assertTrue(condition)` | `expect(condition).toBeTruthy()` |
| `Assert.assertFalse(condition)` | `expect(condition).toBeFalsy()` |
| `Assert.assertNotNull(val)` | `expect(val).not.toBeNull()` |
| `Assert.assertTrue(str.contains(sub))` | `expect(str).toContain(sub)` |
| `Assert.assertTrue(num >= min)` | `expect(num).toBeGreaterThanOrEqual(min)` |
| `@BeforeMethod` | `test.beforeEach()` or fixture setup |
| `@AfterMethod` | `test.afterEach()` or fixture teardown |
| `@BeforeClass` | `test.beforeAll()` |
| `@Test(dataProvider="dp")` | `for (const item of data) { test(...) }` |
| `@Test(groups={"smoke"})` | `test.describe('smoke', ...)` |
| `ExtentReports` | Built-in `html` reporter |
| `Log4j2` | `utils/Logger.ts` |
| `RetryAnalyzer` (test-level) | `retries: 2` in `playwright.config.ts` |
| `RetryAnalyzer` (action-level) | `retryAction()` from `utils/RetryUtils.ts` |
| `Thread.sleep(2000)` ← bad | `await page.waitForTimeout(2000)` ← also bad |

---

## 13. Quick reference cheatsheet

### Start a new page — checklist

```
□ 1. Find selectors using DevTools or `npm run codegen`
□ 2. Create locators/YourPageLocators.ts  (selector strings only)
□ 3. Create pages/YourPage.ts             (extends BasePage, action methods)
□ 4. Add fixture to fixtures/testFixture.ts
□ 5. Write tests in tests/e2e/yourPage.spec.ts
□ 6. Run: npx playwright test tests/e2e/yourPage.spec.ts --headed
```

### Common npm commands

```bash
# Run everything
npm test

# Run with visible browser
npm run test:headed

# Interactive UI mode (explore tests visually)
npm run test:ui

# Run one file
npx playwright test tests/e2e/home.spec.ts

# Run one test by name
npx playwright test -g "shows hero banner"

# Run on a specific browser
npx playwright test --project=firefox

# Debug mode (step through line by line)
npx playwright test --debug

# Record a new test interactively
npm run codegen

# View the HTML report
npm run report

# View a trace file
npx playwright show-trace test-results//trace.zip
```

### Common locator patterns

```typescript
// By CSS selector
this.locate('input#search')
this.locate('.product-card')
this.locate('[data-testid="add-to-cart"]')

// By role (recommended — survives redesigns)
this.locateByRole('button', 'Add to Cart')
this.locateByRole('heading', 'Search Results')
this.locateByRole('textbox')        // any text input

// By text content
this.locateByText('Add to Cart')              // partial match
this.locateByText('Add to Cart', true)        // exact match

// By test ID attribute
this.locateByTestId('cart-icon')

// First / Nth / Last
this.productCards.first()
this.productCards.nth(2)   // 0-based (2 = third item)
this.productCards.last()

// Filter by child text
this.productCards.filter({ hasText: 'Porcelain Plate' })

// Locate within a parent element
const card = this.productCards.nth(0);
const title = card.locator('.product-title');   // title inside that card only
```

### Common wait patterns

```typescript
// Wait for element to appear
await this.waitUtils.waitForVisible(locator);

// Wait for element to disappear (loading spinners!)
await this.waitUtils.waitForHidden(spinnerLocator);

// Wait for page URL to change
await this.waitUtils.waitForURL('/checkout');

// Wait for at least N elements to appear
await this.waitUtils.waitForCount(this.productCards, 5);

// Wait for element text to equal a specific value
await this.waitUtils.waitForText(this.cartBadge, '3');

// Wait for a network API call to complete
await this.waitUtils.waitForNetworkResponse('/api/products');

// Retry a flaky action up to 3 times
await retryAction(
  async () => await locator.click(),
  'my button click',
  3,    // max attempts
  500   // ms between attempts
);

// Custom condition — most flexible
await this.waitUtils.waitForCondition(
  async () => (await this.cart.textContent()) === '2',
  'cart shows 2 items'
);
```

### Common assertion patterns (expect)

```typescript
// Exact equality
expect(title).toBe('Round White Dinner Plate');

// Contains substring
expect(title).toContain('Plate');

// Boolean
expect(isVisible).toBe(true);
expect(isDisabled).toBeFalsy();

// Numbers
expect(count).toBeGreaterThan(0);
expect(price).toBeGreaterThanOrEqual(10);

// Negation — add .not. before any matcher
expect(title).not.toBe('');
expect(count).not.toBe(0);

// Page-level assertions (URL, title)
await expect(page).toHaveURL(/\/search/);
await expect(page).toHaveTitle(/Restaurantware/);

// Element-level assertions (auto-retries until true!)
await expect(locator).toBeVisible();
await expect(locator).toBeEnabled();
await expect(locator).toHaveText('3');
await expect(locator).toHaveCount(12);
await expect(locator).toHaveAttribute('class', /active/);
```

> **Playwright element assertions are special!** `await expect(locator).toBeVisible()` will retry for up to `assertionTimeout` (10s by default) before failing. This is much more reliable than `expect(await locator.isVisible()).toBe(true)` which only checks ONCE.

---

## 👨‍💻 Author

Framework designed and maintained by **Anish Kumar** (Automation Lead).
Architecture mirrors the Java/Selenium/TestNG POM framework — same patterns, TypeScript idioms.

---

## 📜 License

Internal automation use only. All rights reserved.
