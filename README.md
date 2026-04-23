# 🎭 Playwright TypeScript E-Commerce Automation Framework

A robust, scalable, beginner-friendly Playwright + TypeScript framework built using the **Page Object Model (POM)** design pattern — mirroring the structure of your Java/Selenium/TestNG framework.

---

## 📁 Project Structure

```
playwright-framework/
│
├── base/
│   └── BasePage.ts              # Foundation class all pages extend (like BaseTest.java)
│
├── config/
│   ├── config.json              # Settings: URL, browser, headless (like config.properties)
│   └── env.ts                   # Reads config + env variable overrides (like ConfigReader.java)
│
├── fixtures/
│   └── testFixture.ts           # Auto-setup per test: page objects + hooks (like BaseTest + TestListeners)
│
├── locators/
│   ├── HomePageLocators.ts      # All home page CSS selectors in one place
│   └── SearchPageLocators.ts    # All search page selectors (includes dynamic locator functions)
│
├── pages/
│   ├── HomePage.ts              # Page Object for Home Page (actions + getters)
│   └── SearchPage.ts            # Page Object for Search Results Page
│
├── tests/
│   └── e2e/
│       ├── home.spec.ts         # Home page test cases
│       └── search.spec.ts       # Search page test cases
│
├── utils/
│   ├── ActionUtils.ts           # All UI interactions: click, fill, hover (like SeleniumAction.java)
│   ├── WaitUtils.ts             # All wait strategies: visible, hidden, count (like WaitUtils.java)
│   ├── RetryUtils.ts            # Action-level retry logic (like RetryAnalyzer.java)
│   ├── Logger.ts                # Colored, timestamped logging (like Log4j2)
│   └── DataUtils.ts             # Load/generate test data (like Apache POI + JSON-simple)
│
├── test-data/
│   └── testData.json            # Test inputs and expected values
│
├── reports/                     # Auto-generated HTML reports (like ExtentReports)
│
├── playwright.config.ts         # Framework control center (like testng.xml + DriverFactory)
├── package.json                 # Dependencies and npm scripts (like pom.xml)
├── tsconfig.json                # TypeScript compiler config
└── README.md                    # This file
```

---

## 🔧 Technology Stack

| Layer           | Tool                        | Java Equivalent              |
|-----------------|-----------------------------|------------------------------|
| Language        | TypeScript                  | Java                         |
| Build Tool      | npm                         | Maven                        |
| Test Runner     | Playwright Test             | TestNG                       |
| Automation      | Playwright                  | Selenium WebDriver           |
| Design Pattern  | Page Object Model           | Page Object Model            |
| Reporting       | Playwright HTML Report      | ExtentReports                |
| Logging         | Custom Logger               | Log4j2                       |
| Retry Logic     | RetryUtils (action-level)   | RetryAnalyzer.java           |
| Config          | config.json + env.ts        | config.properties            |

---

## ⚙️ Setup

### 1. Install Node.js
Download from: https://nodejs.org (LTS version)

### 2. Clone and install
```bash
git clone <repository-url>
cd playwright-framework
npm install
npx playwright install
```

### 3. Configure
Edit `config/config.json`:
```json
{
  "baseURL": "https://www.restaurantware.com",
  "browser": "chromium",
  "headless": false,
  "retries": 0
}
```

---

## 🚀 Running Tests

```bash
# Run all tests
npm test

# Run with visible browser (great for debugging)
npm run test:headed

# Run with interactive UI explorer
npm run test:ui

# Run specific test file
npm run test:home
npm run test:search

# Run specific test by name
npx playwright test -g "shows hero banner"

# View HTML report after tests
npm run report

# Record a new test (like Selenium IDE)
npm run codegen
```

---

## 🏗️ Core Architecture

### How Components Connect

```
playwright.config.ts          ← Control room: browser, timeout, retries
        ↓
fixtures/testFixture.ts       ← Creates page objects, runs before/after hooks
        ↓
tests/e2e/home.spec.ts        ← Uses fixtures, calls page methods, asserts
        ↓
pages/HomePage.ts             ← User actions: search(), clickLogo(), etc.
        ↓
locators/HomePageLocators.ts  ← WHERE elements are (CSS selectors)
base/BasePage.ts              ← Shared: navigate(), waitForLoad(), screenshots
utils/ActionUtils.ts          ← HOW to click, fill, hover
utils/WaitUtils.ts            ← HOW to wait for elements/conditions
utils/RetryUtils.ts           ← HOW to retry flaky actions
```

### Key Design Decisions

**Lazy Locators (No Stale Elements)**
```typescript
// Playwright Locator — lazy, re-queries DOM every time
this.searchBox = this.locate('#search-input');
// vs Selenium — eagerly finds element, can go stale
WebElement searchBox = driver.findElement(By.id("search-input")); // ← STALE RISK
```

**Auto-waiting (Less Flakiness)**
```typescript
// Playwright automatically waits for: visible, stable, enabled, not-covered
await locator.click(); // Built-in retry if element isn't ready yet
// vs Selenium
wait.until(ExpectedConditions.elementToBeClickable(by)); // Manual every time
driver.findElement(by).click();
```

**Fixture Injection (Clean Setup)**
```typescript
// Test automatically gets pre-built, pre-navigated page object
test('search works', async ({ homePage }) => {
  // homePage is already on restaurantware.com — just use it!
  await homePage.search('plates');
});
```

---

## 🧪 Writing New Tests

### Step 1: Add locators
```typescript
// locators/ProductPageLocators.ts
export const ProductPageLocators = {
  addToCartButton: '[data-testid="add-to-cart"]',
  productTitle: 'h1.product-title',
  price: '.price-current',
} as const;
```

### Step 2: Create page class
```typescript
// pages/ProductPage.ts
export class ProductPage extends BasePage {
  private readonly addToCartBtn;
  private readonly productTitle;

  constructor(page: Page) {
    super(page);
    this.addToCartBtn = this.locate(ProductPageLocators.addToCartButton);
    this.productTitle = this.locate(ProductPageLocators.productTitle);
  }

  async addToCart(): Promise<void> {
    await this.actionUtils.click(this.addToCartBtn, 'Add to Cart');
  }

  async getProductTitle(): Promise<string> {
    return await this.actionUtils.getText(this.productTitle, 'Product Title');
  }
}
```

### Step 3: Add fixture
```typescript
// fixtures/testFixture.ts — add to CustomFixtures type:
type CustomFixtures = {
  homePage: HomePage;
  searchPage: SearchPage;
  productPage: ProductPage; // ← ADD THIS
};

// Then add the fixture:
productPage: async ({ page }, use) => {
  await use(new ProductPage(page));
},
```

### Step 4: Write the test
```typescript
// tests/e2e/product.spec.ts
import { test, expect } from '../../fixtures/testFixture';

test('add to cart works', async ({ homePage, productPage, page }) => {
  await homePage.search('plates');
  // ... navigate to product
  await productPage.addToCart();
  const title = await productPage.getProductTitle();
  expect(title).not.toBe('');
});
```

---

## 📊 Reports

HTML reports are auto-generated in `reports/html-report/` after every run.

```bash
npm run report
# Opens: http://localhost:9323
```

Reports include:
- ✅ Pass/fail status per test
- 📸 Screenshot on failure
- 🎬 Video recording on failure
- 📡 Network trace viewer
- ⏱️ Test duration

---

## 🔄 Retry Strategy

Two levels of retry:

| Level        | Where                  | When to Use                          |
|--------------|------------------------|--------------------------------------|
| Test-level   | `playwright.config.ts` | Whole test fails (browser crash, CI) |
| Action-level | `RetryUtils.ts`        | One action is flaky (animation, slow render) |

```typescript
// Action-level retry in page class:
await retryAction(
  async () => await this.search(keyword),
  'search action',
  3,    // max 3 attempts
  1000  // 1 second between retries
);
```

---

## 🌍 Environment Variables

Override config without editing files — perfect for CI/CD:

```bash
# Run against staging with 2 retries, headless
BASE_URL=https://staging.example.com HEADLESS=true npx playwright test

# CI automatically sets CI=true → retries=2
CI=true npx playwright test
```

---

## 📌 Java → Playwright Cheatsheet

| Java / TestNG                                      | Playwright TypeScript                                    |
|----------------------------------------------------|----------------------------------------------------------|
| `driver.get(url)`                                  | `await page.goto(url)`                                   |
| `driver.findElement(By.css(sel))`                  | `page.locator(sel)` ← lazy, no stale elements!           |
| `element.click()`                                  | `await locator.click()` ← auto-waits!                    |
| `element.sendKeys("text")`                         | `await locator.fill("text")`                             |
| `element.getText()`                                | `await locator.innerText()`                              |
| `driver.findElements(by).size()`                   | `await locator.count()`                                  |
| `new Select(el).selectByVisibleText("opt")`        | `await locator.selectOption({ label: "opt" })`           |
| `((JavascriptExecutor)d).executeScript("...")`     | `await locator.evaluate(el => el.click())`               |
| `actions.moveToElement(el).perform()`              | `await locator.hover()`                                  |
| `wait.until(ExpectedConditions.visibilityOf(el))`  | `await locator.waitFor({ state: 'visible' })`            |
| `Assert.assertEquals(actual, expected)`            | `expect(actual).toBe(expected)`                          |
| `Assert.assertTrue(condition)`                     | `expect(condition).toBeTruthy()`                         |
| `Assert.assertFalse(condition)`                    | `expect(condition).toBeFalsy()`                          |
| `@BeforeMethod`                                    | `test.beforeEach()` or fixture setup                     |
| `@AfterMethod`                                     | `test.afterEach()` or fixture teardown                   |
| `@Test(dataProvider="dp")`                         | `for (const item of data) { test(...) }`                 |
| `ExtentReports`                                    | Built-in HTML reporter                                   |
| `Thread.sleep(2000)` ← bad                         | `await page.waitForTimeout(2000)` ← also bad, use wisely |

---

## 👨‍💻 Author

Framework designed and maintained by Anish Kumar (Automation Lead).
Mirrored from Java/Selenium/TestNG to Playwright/TypeScript with full POM architecture.

---

## 📜 License

Internal automation use only. All rights reserved.
