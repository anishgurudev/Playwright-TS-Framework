/**
 * ============================================================
 * FILE: utils/Logger.ts
 * ============================================================
 * PURPOSE:
 *   Provides structured, colored, timestamped logging for the
 *   entire framework. Every action, wait, error, and debug
 *   message goes through this class.
 *
 * EQUIVALENT IN YOUR JAVA FRAMEWORK:
 *   → Log4j2 (log4j2.xml configuration + @Log4j2 annotation)
 *   In Java, you configured Log4j2 in XML and used:
 *     private static final Logger log = LogManager.getLogger();
 *     log.info("message");
 *
 *   Here, we do the same thing but simpler — no XML config needed.
 *   For production frameworks, you'd replace this with `winston`
 *   or `pino` (popular Node.js logging libraries). But this custom
 *   implementation is perfect for learning and smaller projects.
 *
 * LOG LEVELS (same as Log4j2!):
 *   DEBUG → Verbose details for deep debugging
 *   INFO  → Normal operations ("Navigating to URL", "Clicked button")
 *   WARN  → Something unexpected but recoverable ("Retrying action")
 *   ERROR → Something failed ("Element not found after 10s")
 *
 * WHY STRUCTURED LOGGING MATTERS:
 *   Without logging:  "Test failed."  ← Where? What happened?
 *   With logging:
 *     [10:23:15] [HomePage] INFO  → Clicking: Add to Cart button
 *     [10:23:15] [ActionUtils] WARN → Normal click failed, trying JS click
 *     [10:23:16] [ActionUtils] INFO → ✓ JS Clicked: Add to Cart button
 *     [10:23:16] [HomePage] INFO  → Cart count is now: 1
 *
 *   NOW you know EXACTLY what happened and where to look!
 * ============================================================
 */

// ─── LOG LEVEL ENUM ───────────────────────────────────────────────
// Numeric values let us compare levels:
// DEBUG (0) < INFO (1) < WARN (2) < ERROR (3)
// We can filter out verbose levels in production.
enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

// ─── ANSI COLOR CODES ─────────────────────────────────────────────
// These are special escape sequences that colorize terminal output.
// JAVA EQUIVALENT: Log4j2 with PatternLayout and color plugins.
// Terminal colors make logs MUCH easier to read at a glance!
const Colors = {
  reset: "\x1b[0m", // Back to normal color
  dim: "\x1b[2m", // Dim/grey — for timestamps
  cyan: "\x1b[36m", // Cyan — for context/class names
  green: "\x1b[32m", // Green — for INFO messages
  yellow: "\x1b[33m", // Yellow — for WARN messages
  red: "\x1b[31m", // Red — for ERROR messages
  blue: "\x1b[34m", // Blue — for DEBUG messages
  bold: "\x1b[1m", // Bold — for emphasis
} as const;

// ─── LOGGER CLASS ─────────────────────────────────────────────────
export class Logger {
  // `context` = the name of the class using this logger.
  // e.g., "HomePage", "ActionUtils", "WaitUtils"
  private readonly context: string;

  // Minimum log level to output. Messages BELOW this level are suppressed.
  // Change to LogLevel.DEBUG to see everything.
  // Change to LogLevel.WARN to only see warnings and errors.
  private readonly minLevel: LogLevel;

  /**
   * @param context - Name of the class/module (shown in log output)
   * @param minLevel - Minimum log level to display (default: DEBUG)
   *
   * USAGE:
   *   private readonly logger = new Logger('HomePage');
   *   // OR in BasePage:
   *   this.logger = new Logger(this.constructor.name);
   */
  constructor(context: string, minLevel: LogLevel = LogLevel.DEBUG) {
    this.context = context;
    this.minLevel = minLevel;
  }

  // ─── LOGGING METHODS ────────────────────────────────────────────

  /**
   * DEBUG: Most verbose. Use for tracing execution flow.
   * JAVA EQUIVALENT: log.debug("message")
   *
   * Example output: [10:23:15.042] [WaitUtils] DEBUG   Polling condition...
   */
  debug(message: string, ...args: unknown[]): void {
    this.log(LogLevel.DEBUG, message, ...args);
  }

  /**
   * INFO: Standard operational messages. Use for key actions.
   * JAVA EQUIVALENT: log.info("message")
   *
   * Example output: [10:23:15.100] [HomePage] INFO    Clicking: Search button
   */
  info(message: string, ...args: unknown[]): void {
    this.log(LogLevel.INFO, message, ...args);
  }

  /**
   * WARN: Something unexpected, but test continues.
   * JAVA EQUIVALENT: log.warn("message")
   *
   * Example output: [10:23:16.200] [ActionUtils] WARN   Retrying after failure...
   */
  warn(message: string, ...args: unknown[]): void {
    this.log(LogLevel.WARN, message, ...args);
  }

  /**
   * ERROR: Something failed. Usually precedes a test failure.
   * JAVA EQUIVALENT: log.error("message")
   *
   * Example output: [10:23:17.500] [BasePage] ERROR   Element not found: .product
   */
  error(message: string, ...args: unknown[]): void {
    this.log(LogLevel.ERROR, message, ...args);
  }

  // ─── CORE LOG METHOD ──────────────────────────────────────────

  /**
   * Internal method that formats and prints the log message.
   * All public methods (debug/info/warn/error) call this.
   *
   * OUTPUT FORMAT:
   *   [HH:MM:SS.mmm] [Context] LEVEL   Message
   *   [10:23:15.042] [HomePage] INFO    Navigating to /
   */
  private log(level: LogLevel, message: string, ...args: unknown[]): void {
    // Skip if this level is below our minimum threshold.
    if (level < this.minLevel) return;

    // Format the timestamp: HH:MM:SS.mmm
    const timestamp = new Date().toTimeString().split(" ")[0]; // HH:MM:SS
    const ms = String(new Date().getMilliseconds()).padStart(3, "0"); // mmm

    // Get the color and label for this log level.
    const { color, label } = this.getLevelStyle(level);

    // Format: [10:23:15.042] [HomePage] INFO    Your message here
    const formattedMessage = [
      `${Colors.dim}[${timestamp}.${ms}]${Colors.reset}`, // Timestamp (grey)
      `${Colors.cyan}[${this.context}]${Colors.reset}`, // Context (cyan)
      `${color}${label}${Colors.reset}`, // Level (colored)
      message, // The actual message
      ...args.map((a) => JSON.stringify(a)), // Any extra args
    ].join(" ");

    // Use console.log for INFO/DEBUG, console.error for ERROR.
    // This way ERROR messages go to stderr (important for CI tools).
    if (level === LogLevel.ERROR) {
      console.error(formattedMessage);
    } else {
      console.log(formattedMessage);
    }
  }

  /**
   * Returns the color code and label string for each log level.
   */
  private getLevelStyle(level: LogLevel): { color: string; label: string } {
    switch (level) {
      case LogLevel.DEBUG:
        return { color: Colors.blue, label: "DEBUG  " };
      case LogLevel.INFO:
        return { color: Colors.green, label: "INFO   " };
      case LogLevel.WARN:
        return { color: Colors.yellow, label: "WARN   " };
      case LogLevel.ERROR:
        return { color: Colors.red + Colors.bold, label: "ERROR  " };
      default:
        return { color: Colors.reset, label: "LOG    " };
    }
  }
}

// ─── CONVENIENCE EXPORT ───────────────────────────────────────────
// A simple standalone function for quick logging without instantiating.
// Use this in utility functions (not in classes).
//
// USAGE: log('Something happened') — quick and dirty.
export const log = {
  info: (msg: string) => console.log(`${Colors.green}ℹ️  ${msg}${Colors.reset}`),
  warn: (msg: string) =>
    console.warn(`${Colors.yellow}⚠️  ${msg}${Colors.reset}`),
  error: (msg: string) =>
    console.error(`${Colors.red}❌ ${msg}${Colors.reset}`),
  success: (msg: string) =>
    console.log(`${Colors.green}✅ ${msg}${Colors.reset}`),
};
