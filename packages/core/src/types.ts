import type { LoaderFunction } from "./application/ports/loader";
import type { MoniconLogger } from "./application/ports/logger";
import type { MoniconPluginFunction } from "./application/ports/plugin";

export type { Icon } from "./domain/icon";
export type { MoniconLogger } from "./application/ports/logger";
export type { PluginHookName } from "./domain/errors/plugin-error";

/** Retries and timeout of Monicon's requests: to Iconify and through the loader `fetch`. */
export type MoniconNetworkOptions = {
  /** Retries after a network error, a timeout, a 5xx or a 429. Default 2; 0 turns retries off. */
  retries?: number;
  /**
   * Timeout of each attempt, in milliseconds. Default 15 000, and 120 000 for full collections;
   * when set, it applies to both.
   */
  timeout?: number;
};

export type MoniconConfig = {
  icons?: string[];
  watch?: boolean;
  plugins?: MoniconPluginFunction[];
  loaders?: Record<string, LoaderFunction>;
  collections?: string[];
  /**
   * How to treat the config file. Set it in the options passed to `bootstrap()`, not in the file.
   * - `"optional"` (default): merge the options over the config file, when there is one.
   * - `"required"`: fail with `ConfigFileNotFoundError` when there is none.
   * - `"ignored"`: don't look for one; use only the options.
   */
  configFile?: "optional" | "required" | "ignored";
  network?: MoniconNetworkOptions;
  /**
   * Where Monicon's messages go, instead of the console. It gets the messages without the
   * `[Monicon]` prefix, and is passed to plugins and loaders.
   */
  logger?: MoniconLogger;
};

export type CollectionIcon = {
  body: string;
  width?: number;
  height?: number;
};

export type Collection = {
  prefix: string;
  lastModified: number;
  width?: number;
  height?: number;
  icons: Record<string, CollectionIcon>;
};
