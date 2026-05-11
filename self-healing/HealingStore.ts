/**
 * ============================================================
 * FILE: self-healing/HealingStore.ts
 * ============================================================
 * PURPOSE:
 *   Persists healed selectors so that once a locator is fixed,
 *   it is reused on every future run — without calling Groq again.
 *
 * YOUR STATED CONSTRAINT:
 *   "Storage: JSON file for selector store (swap for DB in prod —
 *    I'll make it interface-driven)"
 *
 * HOW INTERFACE-DRIVEN WORKS HERE:
 *   ISelectorStore defines the contract (what operations are needed).
 *   JsonSelectorStore implements it using a flat JSON file.
 *
 *   To swap to PostgreSQL/SQLite/Redis in production:
 *     1. Create PostgresSelectorStore implements ISelectorStore
 *     2. Change the one line in HealingEngine.ts:
 *        const store = new PostgresSelectorStore(connectionString);
 *     3. Zero other files change. ← That's the point.
 *
 * STORE KEY:
 *   Each entry is keyed by: SHA-256(pageURLPattern + originalSelector)
 *   → Same broken selector on the same page always hits the same record.
 *   → Different pages with the same selector get different records.
 *
 * JAVA EQUIVALENT:
 *   Like a DAO (Data Access Object) pattern with an interface +
 *   a JSON file implementation — swap the implementation without
 *   changing any callers. Like Spring's Repository pattern.
 * ============================================================
 */

import * as fs   from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { healingConfig } from '../config/env';
import { Logger }        from '../utils/Logger';

const logger = new Logger('HealingStore');

// ─── STORE TYPES ──────────────────────────────────────────────────────────

/** One healed selector record stored in the JSON file */
export interface HealedSelectorEntry {
  originalSelector:  string;     // The broken selector that triggered healing
  healedSelector:    string;     // The working replacement selector
  pageURLPattern:    string;     // Regex pattern for the page URL
  healedBy:          'stored' | 'fallback-chain' | 'groq-ai';
  confidence:        number;     // 0.0–1.0 — confidence in this selector
  usageCount:        number;     // How many times this healed selector was used
  successCount:      number;     // How many times it succeeded
  firstHealedAt:     string;     // ISO timestamp
  lastUsedAt:        string;     // ISO timestamp
  successRate:       number;     // successCount / usageCount
}

/** The full JSON file shape */
interface StoreFile {
  _schema: Record<string, unknown>;
  entries: Record<string, HealedSelectorEntry>;
}

// ─── INTERFACE — THE CONTRACT ─────────────────────────────────────────────
// All callers depend on this interface, not on JsonSelectorStore directly.
// This is what makes the storage swappable.

export interface ISelectorStore {
  /** Look up a healed selector for a given broken selector + page URL */
  get(originalSelector: string, pageURL: string): HealedSelectorEntry | null;

  save(entry: Omit<HealedSelectorEntry, 'usageCount' | 'successCount' | 'firstHealedAt' | 'lastUsedAt' | 'successRate'>): void;

  /** Increment usage count and update success rate after a healed selector is used */
  recordUsage(originalSelector: string, pageURL: string, succeeded: boolean): void;

  /** Get all entries — used by the healing report script */
  getAll(): HealedSelectorEntry[];

  /** Total number of entries */
  count(): number;
}

// ─── JSON SELECTOR STORE — IMPLEMENTATION ────────────────────────────────

export class JsonSelectorStore implements ISelectorStore {

  private readonly storeFilePath: string;
  private cache: StoreFile | null = null;  // In-memory cache — avoid repeated disk reads

  constructor(storeFilePath?: string) {
    this.storeFilePath = storeFilePath ?? healingConfig.storeFile;
    this.ensureFileExists();
  }

  // ─── GET ──────────────────────────────────────────────────────────────

  /**
   * Look up a previously healed selector.
   *
   * @param originalSelector  The selector that just failed
   * @param pageURL           The current page URL
   * @returns                 The healed entry, or null if not found
   *
   * This is checked at the START of the healing process.
   * If we find a match here, we skip the fallback chain AND Groq entirely.
   * → Zero cost, instant healing for known-broken selectors.
   */
  get(originalSelector: string, pageURL: string): HealedSelectorEntry | null {
    const store = this.load();
    const key   = this.buildKey(originalSelector, pageURL);
    const entry = store.entries[key] ?? null;

    if (entry) {
      logger.info(
        `✓ Found stored healing for "${originalSelector}" → "${entry.healedSelector}" ` +
        `(used ${entry.usageCount}x, success rate: ${(entry.successRate * 100).toFixed(0)}%)`
      );
    }

    return entry;
  }

  // ─── SAVE ─────────────────────────────────────────────────────────────

  /**
   * Persist a newly healed selector to the JSON store.
   * If an entry for this key already exists, it is OVERWRITTEN
   * (the new selector was validated and is better than the old one).
   */
  save(entry: Omit<HealedSelectorEntry, 'usageCount' | 'successCount' | 'firstHealedAt' | 'lastUsedAt' | 'successRate'>): void {
    const store = this.load();
    const key   = this.buildKey(entry.originalSelector, entry.pageURLPattern);

    const now = new Date().toISOString();

    // If entry already exists, preserve its usage history.
    const existing = store.entries[key];

    store.entries[key] = {
      ...entry,
      usageCount:    existing ? existing.usageCount + 1 : 1,
      successCount:  existing ? existing.successCount + 1 : 1,
      firstHealedAt: existing ? existing.firstHealedAt : now,
      lastUsedAt:    now,
      successRate:   1.0,   // Just healed successfully — reset to 100%
    };

    this.persist(store);

    logger.info(
      `💾 Saved healed selector: "${entry.originalSelector}" → "${entry.healedSelector}" ` +
      `(healed by: ${entry.healedBy}, confidence: ${(entry.confidence * 100).toFixed(0)}%)`
    );
  }

  // ─── RECORD USAGE ─────────────────────────────────────────────────────

  /**
   * Update usage statistics after a healed selector is attempted.
   * Called by HealingEngine after each use — builds the success rate over time.
   *
   * If success rate drops below 50%, the entry should be re-healed.
   * (HealingEngine checks this and re-triggers healing if needed.)
   */
  recordUsage(originalSelector: string, pageURL: string, succeeded: boolean): void {
    const store = this.load();
    const key   = this.buildKey(originalSelector, pageURL);
    const entry = store.entries[key];

    if (!entry) return;

    entry.usageCount++;
    if (succeeded) entry.successCount++;
    entry.successRate = entry.successCount / entry.usageCount;
    entry.lastUsedAt  = new Date().toISOString();

    this.persist(store);
  }

  // ─── GET ALL / COUNT ──────────────────────────────────────────────────

  getAll(): HealedSelectorEntry[] {
    return Object.values(this.load().entries);
  }

  count(): number {
    return Object.keys(this.load().entries).length;
  }

  // ─── INTERNAL HELPERS ─────────────────────────────────────────────────

  /**
   * Build the lookup key from originalSelector + pageURL.
   * Using SHA-256 keeps keys short and consistent regardless of
   * how long the selector or URL is.
   */
  private buildKey(originalSelector: string, pageURL: string): string {
    // Normalise URL: remove query params and hash so slight URL differences
    // don't create duplicate entries.
    const normalisedURL = this.normaliseURL(pageURL);
    const raw = `${normalisedURL}::${originalSelector}`;
    return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
    // Slice to 16 chars — collision risk negligible for a selector store of <10k entries
  }

  /** Strip query params and trailing slashes for stable key generation */
  private normaliseURL(url: string): string {
    try {
      const parsed = new URL(url);
      // Keep: protocol + hostname + pathname
      // Strip: search (?q=...), hash (#section), trailing slash
      return `${parsed.protocol}//${parsed.hostname}${parsed.pathname}`.replace(/\/$/, '');
    } catch {
      // If URL parsing fails (relative URL etc.), use as-is
      return url.split('?')[0]?.split('#')[0] ?? url;
    }
  }

  /** Load and cache the store file */
  private load(): StoreFile {
    if (this.cache) return this.cache;

    try {
      const raw  = fs.readFileSync(this.storeFilePath, 'utf-8');
      this.cache = JSON.parse(raw) as StoreFile;
    } catch {
      logger.warn(`Could not read store file at ${this.storeFilePath}. Starting fresh.`);
      this.cache = this.emptyStore();
    }

    return this.cache;
  }

  /** Write the current state to disk + invalidate cache */
  private persist(store: StoreFile): void {
    this.ensureDirectoryExists();
    fs.writeFileSync(this.storeFilePath, JSON.stringify(store, null, 2), 'utf-8');
    this.cache = store;  // Update cache with saved state
  }

  private ensureFileExists(): void {
    if (!fs.existsSync(this.storeFilePath)) {
      this.ensureDirectoryExists();
      fs.writeFileSync(this.storeFilePath, JSON.stringify(this.emptyStore(), null, 2));
      logger.info(`Created new healing store: ${this.storeFilePath}`);
    }
  }

  private ensureDirectoryExists(): void {
    const dir = path.dirname(this.storeFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  private emptyStore(): StoreFile {
    return {
      _schema: {
        _version: '1.0',
        _note:    'Auto-managed by HealingStore.ts. Swap storage by implementing ISelectorStore.',
      },
      entries: {},
    };
  }
}
