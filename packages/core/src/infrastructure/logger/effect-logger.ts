import { Array as Arr, Logger } from "effect";
import type { MoniconLogger } from "../../application/ports/logger";

const write =
  (method: "log" | "warn" | "error") =>
  (message: string, ...error: unknown[]) =>
    console[method](`[Monicon] ${message}`, ...error);

/** The default logger: the console, with every message prefixed by `[Monicon] `. */
export const consoleLogger: MoniconLogger = {
  info: write("log"),
  warn: write("warn"),
  error: write("error"),
};

/**
 * An Effect logger that writes to a `MoniconLogger`: `Effect.logInfo` to `info`, `logWarning` to
 * `warn`, `logError` and `logFatal` to `error`. The first message is the text and the second, if
 * any, the error behind it. Debug and trace messages are dropped.
 */
export const toEffectLogger = (logger: MoniconLogger) =>
  Logger.make(({ logLevel, message }) => {
    const [text, error] = Arr.isArray(message) ? message : [message];

    const args: [string, ...unknown[]] =
      error === undefined ? [String(text)] : [String(text), error];

    switch (logLevel) {
      case "Info":
        return logger.info(...args);
      case "Warn":
        return logger.warn(...args);
      case "Error":
      case "Fatal":
        return logger.error(...args);
    }
  });

/** Send every Effect log to `logger`, the console's by default, instead of Effect's own loggers. */
export const layer = (logger: MoniconLogger = consoleLogger) =>
  Logger.layer([toEffectLogger(logger)]);
