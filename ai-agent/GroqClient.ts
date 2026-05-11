/**
 * ============================================================
 * FILE: ai-agent/GroqClient.ts
 * ============================================================
 * PURPOSE:
 *   The single gateway for ALL Groq API calls in the framework.
 *   Handles: auth, retry with exponential backoff, rate-limit
 *   detection, timeout, and structured JSON response parsing.
 *
 * DESIGN PRINCIPLES (your stated constraints):
 *   ✅ Groq called ONLY on failure — this class has no auto-trigger.
 *      Callers (SelectorHealer, TestCaseGenerator) decide WHEN to call.
 *   ✅ Costs kept low — temperature=0.2 (fewer hallucinations),
 *      maxTokens capped, retry count bounded.
 *   ✅ Structured JSON output — system prompt enforces JSON-only response
 *      so callers never need to parse free-form text.
 *
 * TWO USE CASES that call this client:
 *   1. SelectorHealer.ts   → healing broken locators at test runtime
 *   2. TestCaseGenerator.ts → generating test cases from feature descriptions
 *
 * JAVA EQUIVALENT:
 *   Like an Apache HttpClient wrapper with retry interceptor +
 *   Jackson ObjectMapper for JSON — but for the Groq REST API.
 * ============================================================
 */

import Groq from 'groq-sdk';
import { aiConfig } from '../config/env';
import { Logger }   from '../utils/Logger';

const logger = new Logger('GroqClient');

// ─── TYPE DEFINITIONS ─────────────────────────────────────────────────────

/** A single message in the conversation sent to the model */
export interface ChatMessage {
  role:    'system' | 'user' | 'assistant';
  content: string;
}

/** What every Groq API call returns after parsing */
export interface GroqResponse<T = unknown> {
  data:           T;          // Parsed JSON from the model's response
  rawText:        string;     // The raw text string before JSON.parse
  model:          string;     // Which model actually answered
  promptTokens:   number;     // Input token count (affects cost)
  completionTokens: number;   // Output token count (affects cost)
  totalTokens:    number;     // promptTokens + completionTokens
  latencyMs:      number;     // How long the API call took
}

/** Options you can override per-call */
export interface GroqCallOptions {
  temperature?: number;     // 0.0 = deterministic, 1.0 = creative. Default: from config
  maxTokens?:   number;     // Max response length. Default: from config
  timeoutMs?:   number;     // Per-call timeout. Default: from config
  maxRetries?:  number;     // Override retry count for this call
}

// ─── GROQ CLIENT CLASS ────────────────────────────────────────────────────

export class GroqClient {

  private readonly client: Groq;
  private readonly model:  string;

  constructor() {
    // Validate API key exists before constructing.
    // Fail fast here rather than getting a cryptic network error later.
    if (!aiConfig.apiKey) {
      throw new Error(
        'GroqClient: GROQ_API_KEY is not set.\n' +
        'Add it to your .env file: GROQ_API_KEY=your_key_here\n' +
        'Get a free key at: https://console.groq.com'
      );
    }

    // Initialise the official Groq SDK client.
    // The SDK handles HTTP, JSON serialisation, and streaming internally.
    this.client = new Groq({ apiKey: aiConfig.apiKey });
    this.model  = aiConfig.model;

    logger.info(`GroqClient initialised. Model: ${this.model}`);
  }

  // ─── PRIMARY METHOD ─────────────────────────────────────────────────────

  /**
   * Send a chat request to Groq and return a TYPED parsed response.
   *
   * KEY DESIGN DECISIONS:
   *   - System prompt always instructs the model to respond in JSON only.
   *     This gives us machine-parseable output without post-processing.
   *   - Retry with exponential backoff handles transient 429 / 5xx errors.
   *   - Generic <T> lets callers type the expected response shape.
   *
   * @param messages  Conversation history. At minimum: [systemMsg, userMsg]
   * @param options   Optional per-call overrides for temperature, tokens, etc.
   * @returns         Typed GroqResponse<T> with parsed data + usage stats
   *
   * USAGE EXAMPLE (in SelectorHealer.ts):
   *   const response = await client.chat<HealedSelectorsPayload>([
   *     { role: 'system', content: HEALING_SYSTEM_PROMPT },
   *     { role: 'user',   content: buildHealingPrompt(failureContext) },
   *   ]);
   *   const selectors = response.data.candidates;
   */
  async chat<T = unknown>(
    messages: ChatMessage[],
    options:  GroqCallOptions = {}
  ): Promise<GroqResponse<T>> {

    const temperature = options.temperature ?? aiConfig.temperature;
    const maxTokens   = options.maxTokens   ?? aiConfig.maxTokens;
    const maxRetries  = options.maxRetries  ?? aiConfig.maxRetries;

    logger.info(
      `Groq call → model: ${this.model}, ` +
      `messages: ${messages.length}, ` +
      `temp: ${temperature}, maxTokens: ${maxTokens}`
    );

    const startMs = Date.now();

    // retryWithBackoff handles the actual API call + all retry logic.
    const completion = await this.retryWithBackoff(
      () => this.client.chat.completions.create({
        model:       this.model,
        messages:    messages,
        temperature: temperature,
        max_tokens:  maxTokens,

        // response_format: json_object forces the model to return valid JSON.
        // This is the Groq equivalent of OpenAI's json_mode.
        // Combined with our system prompt, guarantees parseable output.
        response_format: { type: 'json_object' },
      }),
      maxRetries
    );

    const latencyMs = Date.now() - startMs;

    // Extract the text content from the first completion choice.
    const rawText = completion.choices[0]?.message?.content ?? '';

    if (!rawText) {
      throw new Error('GroqClient: Empty response from model. No content in choices[0].');
    }

    // Parse the JSON response into the caller's expected type T.
    let parsedData: T;
    try {
      parsedData = JSON.parse(rawText) as T;
    } catch (parseError) {
      logger.error(`JSON parse failed. Raw response:\n${rawText}`);
      throw new Error(
        `GroqClient: Model returned non-JSON response.\n` +
        `Raw text: ${rawText.slice(0, 200)}...\n` +
        `Parse error: ${String(parseError)}`
      );
    }

    // Log usage for cost monitoring.
    const usage = completion.usage;
    logger.info(
      `✓ Groq response received in ${latencyMs}ms. ` +
      `Tokens: ${usage?.total_tokens ?? 'unknown'} ` +
      `(prompt: ${usage?.prompt_tokens}, completion: ${usage?.completion_tokens})`
    );

    return {
      data:             parsedData,
      rawText:          rawText,
      model:            completion.model,
      promptTokens:     usage?.prompt_tokens     ?? 0,
      completionTokens: usage?.completion_tokens ?? 0,
      totalTokens:      usage?.total_tokens      ?? 0,
      latencyMs:        latencyMs,
    };
  }

  // ─── RETRY WITH EXPONENTIAL BACKOFF ────────────────────────────────────

  /**
   * Retry the given async operation up to maxRetries times.
   * Uses exponential backoff: 1s → 2s → 4s between attempts.
   *
   * Handles:
   *   - 429 Too Many Requests  → back off and retry (rate limit)
   *   - 500/503 Server Error   → back off and retry (transient)
   *   - Network timeout        → back off and retry
   *   - 400 Bad Request        → throw immediately (our bug, not transient)
   *   - 401 Unauthorised       → throw immediately (wrong API key)
   *
   * @param operation  The async function to retry
   * @param maxRetries Maximum number of attempts
   */
  private async retryWithBackoff<R>(
    operation:  () => Promise<R>,
    maxRetries: number
  ): Promise<R> {

    let lastError: unknown;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();

      } catch (error: unknown) {
        lastError = error;

        // Type-guard to extract HTTP status from Groq SDK errors.
        const status = this.extractStatus(error);

        // Non-retryable errors — throw immediately.
        if (status === 401) {
          throw new Error(
            'GroqClient: 401 Unauthorised — check your GROQ_API_KEY in .env'
          );
        }
        if (status === 400) {
          throw new Error(
            `GroqClient: 400 Bad Request — invalid prompt or parameters.\n${String(error)}`
          );
        }

        // Last attempt — stop retrying.
        if (attempt === maxRetries) break;

        // Exponential backoff: 1000ms * 2^(attempt-1) → 1s, 2s, 4s ...
        const delayMs = 1000 * Math.pow(2, attempt - 1);

        const reason = status === 429
          ? `Rate limit hit (429)`
          : `Error (status: ${status ?? 'unknown'})`;

        logger.warn(
          `Groq attempt ${attempt}/${maxRetries} failed: ${reason}. ` +
          `Retrying in ${delayMs}ms...`
        );

        await this.sleep(delayMs);
      }
    }

    throw new Error(
      `GroqClient: All ${maxRetries} attempts failed.\n` +
      `Last error: ${String(lastError)}`
    );
  }

  // ─── HELPERS ────────────────────────────────────────────────────────────

  /** Extract HTTP status code from various error shapes */
  private extractStatus(error: unknown): number | undefined {
    if (typeof error === 'object' && error !== null) {
      const e = error as Record<string, unknown>;
      // Groq SDK wraps errors with a .status property
      if (typeof e['status'] === 'number') return e['status'];
      // Also check nested .error.status
      const inner = e['error'] as Record<string, unknown> | undefined;
      if (inner && typeof inner['status'] === 'number') return inner['status'];
    }
    return undefined;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// ─── SINGLETON FACTORY ────────────────────────────────────────────────────
// Single shared GroqClient instance across the whole framework.
// Lazy: only created when first needed — no cost if healing never triggers.
//
// WHY SINGLETON?
//   The Groq SDK client holds an HTTP connection pool.
//   Creating a new instance per call wastes connections + auth overhead.
//
// USAGE:
//   import { getGroqClient } from '../ai-agent/GroqClient';
//   const client = getGroqClient();
//   const response = await client.chat([...]);

let _instance: GroqClient | null = null;

export function getGroqClient(): GroqClient {
  if (!_instance) {
    _instance = new GroqClient();
  }
  return _instance;
}
