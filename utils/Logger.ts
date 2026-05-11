/**
 * FILE: utils/Logger.ts
 * Coloured, timestamped, levelled logging.
 * JAVA EQUIVALENT: Log4j2
 */

enum LogLevel { DEBUG = 0, INFO = 1, WARN = 2, ERROR = 3 }

const C = {
  reset: '\x1b[0m', dim: '\x1b[2m', cyan: '\x1b[36m',
  green: '\x1b[32m', yellow: '\x1b[33m', red: '\x1b[31m',
  blue: '\x1b[34m', bold: '\x1b[1m',
} as const;

export class Logger {
  private readonly context: string;
  private readonly minLevel: LogLevel;

  constructor(context: string, minLevel: LogLevel = LogLevel.DEBUG) {
    this.context  = context;
    this.minLevel = minLevel;
  }

  debug(msg: string, ...args: unknown[]): void { this.log(LogLevel.DEBUG, msg, ...args); }
  info (msg: string, ...args: unknown[]): void { this.log(LogLevel.INFO,  msg, ...args); }
  warn (msg: string, ...args: unknown[]): void { this.log(LogLevel.WARN,  msg, ...args); }
  error(msg: string, ...args: unknown[]): void { this.log(LogLevel.ERROR, msg, ...args); }

  private log(level: LogLevel, message: string, ...args: unknown[]): void {
    if (level < this.minLevel) return;
    const ts  = new Date().toTimeString().split(' ')[0] ?? '';
    const ms  = String(new Date().getMilliseconds()).padStart(3, '0');
    const { color, label } = this.style(level);
    const line = [
      `${C.dim}[${ts}.${ms}]${C.reset}`,
      `${C.cyan}[${this.context}]${C.reset}`,
      `${color}${label}${C.reset}`,
      message,
      ...args.map(a => JSON.stringify(a)),
    ].join(' ');
    level === LogLevel.ERROR ? console.error(line) : console.log(line);
  }

  private style(level: LogLevel): { color: string; label: string } {
    switch (level) {
      case LogLevel.DEBUG: return { color: C.blue,             label: 'DEBUG  ' };
      case LogLevel.INFO:  return { color: C.green,            label: 'INFO   ' };
      case LogLevel.WARN:  return { color: C.yellow,           label: 'WARN   ' };
      case LogLevel.ERROR: return { color: C.red + C.bold,     label: 'ERROR  ' };
      default:             return { color: C.reset,            label: 'LOG    ' };
    }
  }
}
