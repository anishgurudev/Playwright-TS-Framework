/**
 * FILE: utils/DataUtils.ts
 * Load JSON test data and generate random values.
 * JAVA EQUIVALENT: Apache POI + JSON-simple + RandomStringUtils
 */

import * as fs   from 'fs';
import * as path from 'path';
import { Logger } from './Logger';

const logger = new Logger('DataUtils');

type JsonObject = Record<string, unknown>;

export function loadTestData<T extends JsonObject>(fileName: string): T {
  const filePath = path.resolve(__dirname, `../test-data/${fileName}.json`);
  logger.info(`Loading test data: ${filePath}`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Test data file not found: ${filePath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  logger.info(`✓ Loaded: ${fileName}.json`);
  return parsed;
}

export function getNestedValue<T>(data: JsonObject, keyPath: string): T | undefined {
  const keys = keyPath.split('.');
  let current: unknown = data;
  for (const key of keys) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as JsonObject)[key];
  }
  return current as T;
}

export function generateRandomEmail(domain = 'playwright-test.com'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `testuser_${rand}@${domain}`;
}

export function generateRandomString(length = 8, prefix = ''): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result  = prefix;
  for (let i = 0; i < length; i++) result += chars[Math.floor(Math.random() * chars.length)];
  return result;
}

export function generateRandomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function getTodayDate(): string {
  return new Date().toISOString().split('T')[0] ?? '';
}

export function getFutureDate(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().split('T')[0] ?? '';
}
