/**
 * ============================================================
 * FILE: utils/DataUtils.ts
 * ============================================================
 * PURPOSE:
 *   Provides utilities for loading, accessing, and generating
 *   test data from JSON files or programmatically.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → Apache POI (for Excel) + OpenCSV (for CSV) + JSON-simple
 *   You used these for data-driven testing.
 *   Here, we use JSON files — simpler and version-control friendly.
 *
 * DATA-DRIVEN TESTING EXPLAINED:
 *   Instead of hardcoding test values:
 *     await searchPage.search('plates');  ← Hardcoded
 *
 *   You pull values from external data:
 *     const data = loadTestData('home');
 *     await searchPage.search(data.searchKeyword);  ← Data-driven
 *
 *   WHY?
 *   1. Run the SAME test with DIFFERENT data (parameterized tests).
 *   2. Business team can update test data without touching code.
 *   3. Sensitive data (emails, passwords) stays out of source code.
 *
 * DATA SOURCES IN ORDER OF PREFERENCE:
 *   1. Environment variables (.env file) → For secrets/passwords
 *   2. JSON files (test-data/) → For test scenarios and inputs
 *   3. Hardcoded constants → Only for truly static values
 * ============================================================
 */

import * as fs from "fs"; // Node.js built-in: read/write files
import * as path from "path"; // Node.js built-in: handle file paths
import { Logger } from "./Logger";

const logger = new Logger("DataUtils");

// ─── TYPE DEFINITIONS ─────────────────────────────────────────────

// TypeScript's generic Record type allows any JSON structure.
// Record<string, unknown> = { key: anyValue, key2: anyValue }
type JsonObject = Record<string, unknown>;

// ─── LOAD TEST DATA FROM JSON FILE ────────────────────────────────

/**
 * Load test data from a JSON file.
 *
 * JAVA EQUIVALENT:
 *   Reading from Excel: new XSSFWorkbook(new FileInputStream(file))
 *   Reading from JSON: new JSONParser().parse(new FileReader(file))
 *
 * @param fileName - Name of the JSON file (without .json extension)
 *                   Looks in: test-data/<fileName>.json
 * @returns Typed object with the JSON data
 *
 * EXAMPLE:
 *   // File: test-data/homePageData.json
 *   // Content: { "searchKeyword": "plates", "expectedCount": 12 }
 *
 *   const data = loadTestData<HomePageData>('homePageData');
 *   console.log(data.searchKeyword); // "plates"
 *
 * GENERIC TYPE <T>:
 *   The <T> lets you define the SHAPE of what you expect back.
 *   This gives you TypeScript autocomplete and type checking!
 */
export function loadTestData<T extends JsonObject>(fileName: string): T {
  // Build the full path to the JSON file.
  // __dirname = directory of THIS file (utils/)
  // '../test-data/' = go up one level, then into test-data/
  const filePath = path.resolve(__dirname, `../test-data/${fileName}.json`);

  logger.info(`Loading test data from: ${filePath}`);

  // Check if file exists before reading.
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Test data file not found: ${filePath}\n` +
        `Make sure you created test-data/${fileName}.json`
    );
  }

  // Read the file content (synchronous — fine for test setup).
  const rawContent = fs.readFileSync(filePath, "utf-8");

  // Parse JSON string into a JavaScript object.
  // JAVA EQUIVALENT: new ObjectMapper().readValue(content, YourClass.class)
  const parsed = JSON.parse(rawContent) as T;

  logger.info(`✓ Loaded test data: ${fileName}.json`);
  return parsed;
}

// ─── GET NESTED VALUE ─────────────────────────────────────────────

/**
 * Safely get a nested value from a JSON object using a dot-path.
 *
 * JAVA EQUIVALENT: JSONObject.getJSONObject("user").getString("email")
 *
 * @param data - The JSON object
 * @param keyPath - Dot-separated path to the value
 *
 * EXAMPLE:
 *   const email = getNestedValue(data, 'user.credentials.email');
 *   // data = { user: { credentials: { email: 'test@test.com' } } }
 *   // returns: 'test@test.com'
 */
export function getNestedValue<T>(
  data: JsonObject,
  keyPath: string
): T | undefined {
  // Split 'user.credentials.email' into ['user', 'credentials', 'email']
  const keys = keyPath.split(".");

  // Traverse the object one key at a time.
  // `reduce` starts with `data` and digs deeper at each step.
  let current: unknown = data;
  for (const key of keys) {
    if (current === null || typeof current !== "object") {
      return undefined; // Can't go deeper — path doesn't exist.
    }
    current = (current as JsonObject)[key];
  }

  return current as T;
}

// ─── RANDOM DATA GENERATORS ───────────────────────────────────────
// Useful for generating unique test data on the fly.
// JAVA EQUIVALENT: RandomStringUtils from Apache Commons

/**
 * Generate a random email address.
 * Useful for registration tests where email must be unique.
 *
 * EXAMPLE OUTPUT: testuser_a1b2c3@playwright-test.com
 */
export function generateRandomEmail(domain: string = "playwright-test.com"): string {
  const randomPart = Math.random().toString(36).slice(2, 8); // 6 random chars
  const email = `testuser_${randomPart}@${domain}`;
  logger.debug(`Generated random email: ${email}`);
  return email;
}

/**
 * Generate a random string of specified length.
 *
 * @param length - Number of characters to generate
 * @param prefix - Optional prefix (e.g., 'Test_')
 *
 * EXAMPLE: generateRandomString(8, 'Order_') → 'Order_a1b2c3d4'
 */
export function generateRandomString(
  length: number = 8,
  prefix: string = ""
): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let result = prefix;
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

/**
 * Generate a random integer within a range.
 *
 * @param min - Minimum value (inclusive)
 * @param max - Maximum value (inclusive)
 *
 * EXAMPLE: generateRandomInt(1, 10) → 7
 */
export function generateRandomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Generate a random phone number (US format).
 * EXAMPLE OUTPUT: "555-867-5309"
 */
export function generateRandomPhone(): string {
  const area = generateRandomInt(200, 999);
  const prefix = generateRandomInt(200, 999);
  const line = generateRandomInt(1000, 9999);
  return `${area}-${prefix}-${line}`;
}

// ─── PARAMETERIZED TEST DATA ──────────────────────────────────────

/**
 * Create test data sets for parameterized/data-driven tests.
 *
 * JAVA EQUIVALENT: @DataProvider in TestNG
 * In TestNG: @DataProvider returns Object[][] — each row is a test run.
 * In Playwright: Use test.each() — same concept!
 *
 * @param scenarios - Array of test scenario objects
 * @returns Same array (typed) — ready for test.each()
 *
 * USAGE IN TESTS:
 *   const searchScenarios = createTestScenarios([
 *     { keyword: 'plates', expectedMinResults: 10 },
 *     { keyword: 'cups',   expectedMinResults: 5 },
 *     { keyword: 'zzz123', expectedMinResults: 0 }, // No results case
 *   ]);
 *
 *   for (const scenario of searchScenarios) {
 *     test(`Search: ${scenario.keyword}`, async ({ homePage }) => {
 *       await homePage.search(scenario.keyword);
 *       // assert...
 *     });
 *   }
 */
export function createTestScenarios<T extends JsonObject>(scenarios: T[]): T[] {
  logger.info(`Created ${scenarios.length} test scenarios`);
  return scenarios;
}

// ─── DATE UTILITIES ───────────────────────────────────────────────

/**
 * Get today's date formatted as 'YYYY-MM-DD'.
 * Useful for date picker tests.
 */
export function getTodayDate(): string {
  return new Date().toISOString().split("T")[0]!;
}

/**
 * Get a future date formatted as 'YYYY-MM-DD'.
 * @param daysAhead - How many days in the future
 */
export function getFutureDate(daysAhead: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  return date.toISOString().split("T")[0]!;
}
