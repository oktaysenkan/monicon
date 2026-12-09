import merge from "deepmerge";
import { Effect } from "effect";
import type { LoaderFunction } from "../application/ports/loader";
import type { MoniconLogger } from "../application/ports/logger";
import type { MoniconPluginFunction } from "../application/ports/plugin";
import { validateConfig } from "../domain/config/validate-config";
import type { InvalidConfigError } from "../domain/errors/invalid-config-error";
import type { MoniconConfig, MoniconNetworkOptions } from "../types";

/** The merged and validated config of a generation. */
export type ResolvedConfig = {
  icons: string[];
  collections: string[];
  watch: boolean;
  requireConfigFile: boolean;
  plugins: MoniconPluginFunction[];
  loaders: Record<string, LoaderFunction>;
  network: MoniconNetworkOptions | undefined;
  logger: MoniconLogger | undefined;
};

const defaults = {
  icons: [],
  collections: [],
  watch: false,
  requireConfigFile: false,
  plugins: [],
  loaders: {},
};

const isPlainObject = (value: unknown) => {
  if (typeof value !== "object" || value === null) return false;

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
};

/**
 * Merge the config file and the options passed to `bootstrap()` over the defaults, as 2.x does:
 * arrays are concatenated and objects merged. Only arrays and plain objects are merged or cloned,
 * so class instances keep their prototype, and a `logger` is taken from the last source that has
 * one instead of being merged.
 */
const mergeConfigs = (fileConfig: object, options: object) =>
  merge.all<Record<string, unknown>>([defaults, fileConfig, options], {
    isMergeableObject: (value) => Array.isArray(value) || isPlainObject(value),
    customMerge: (key) => (key === "logger" ? (_previous, next) => next : undefined),
  });

/**
 * Resolve the config of a generation from the config file's export and the options passed to
 * `bootstrap()`. Fails with `InvalidConfigError` naming the first field of the wrong type.
 */
export const resolveConfig = (
  fileConfig: unknown,
  options: MoniconConfig | undefined
): Effect.Effect<ResolvedConfig, InvalidConfigError> =>
  Effect.gen(function* () {
    yield* validateConfig(fileConfig ?? {});
    yield* validateConfig(options ?? {});

    const config = mergeConfigs(fileConfig ?? {}, options ?? {});

    yield* validateConfig(config);

    const resolved = config as unknown as ResolvedConfig;

    return { ...resolved, plugins: Array.from(new Set(resolved.plugins)) };
  });
