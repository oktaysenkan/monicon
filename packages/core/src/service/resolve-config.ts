import merge from "deepmerge";
import { Array as Arr, Effect, Predicate } from "effect";
import type { LoaderFunction } from "../application/ports/loader";
import type { MoniconLogger } from "../application/ports/logger";
import type { MoniconPluginFunction } from "../application/ports/plugin";
import type { InvalidConfigError } from "../domain/errors/invalid-config-error";
import type { MoniconConfig, MoniconNetworkOptions } from "../types";
import { decodeConfig, isLogger } from "./decode-config";

/** The merged and validated config of a generation. */
export type ResolvedConfig = {
  readonly icons: ReadonlyArray<string>;
  readonly collections: ReadonlyArray<string>;
  readonly watch: boolean;
  readonly requireConfigFile: boolean;
  readonly plugins: ReadonlyArray<MoniconPluginFunction>;
  readonly loaders: Readonly<Record<string, LoaderFunction>>;
  readonly network: MoniconNetworkOptions | undefined;
  readonly logger: MoniconLogger | undefined;
};

/** An object literal or `Object.create(null)`, not a class instance */
const isPlainObject = (value: unknown) =>
  Predicate.isObject(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));

/**
 * Merge the config file and the options passed to `bootstrap()`, as 2.x does:
 * arrays are concatenated and objects merged. Only arrays and plain objects are merged or cloned,
 * so class instances keep their prototype, and a `logger` is taken from the last source that has
 * one instead of being merged.
 */
const mergeConfigs = (fileConfig: object, options: object) =>
  merge.all<Record<string, unknown>>([fileConfig, options], {
    isMergeableObject: (value) => Array.isArray(value) || isPlainObject(value),
    customMerge: (key) =>
      key === "logger" ? (_previous, next) => next : undefined,
  });

/**
 * Resolve the config of a generation from the config file's export and the options passed to
 * `bootstrap()`. Fails with `InvalidConfigError` naming the first field of the wrong type.
 */
export const resolveConfig = Effect.fnUntraced(function* (
  fileConfig: unknown,
  options: MoniconConfig | undefined,
): Effect.fn.Return<ResolvedConfig, InvalidConfigError> {
  yield* decodeConfig(fileConfig ?? {});
  yield* decodeConfig(options ?? {});

  const merged = mergeConfigs(fileConfig ?? {}, options ?? {});
  const config = yield* decodeConfig(merged);

  return {
    icons: config.icons ?? [],
    collections: config.collections ?? [],
    watch: config.watch ?? false,
    requireConfigFile: config.requireConfigFile ?? false,
    plugins: Arr.dedupe(config.plugins ?? []),
    loaders: config.loaders ?? {},
    network: config.network,
    // The decoded logger is a copy of its methods, without the class a logger may have
    logger: isLogger(merged.logger) ? merged.logger : undefined,
  };
});
