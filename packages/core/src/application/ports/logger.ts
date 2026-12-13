/**
 * Where Monicon's messages go. The default writes to the console with a `[Monicon] ` prefix; a
 * custom logger gets the messages without it. `error` is the error behind the message, if any.
 */
export type MoniconLogger = {
  info(message: string, error?: unknown): void;
  warn(message: string, error?: unknown): void;
  error(message: string, error?: unknown): void;
};
