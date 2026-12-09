import { Effect } from "effect";
import { InvalidConfigError } from "../errors/invalid-config-error";

type Check = (value: unknown) => boolean;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isFunction: Check = (value) => typeof value === "function";

const arrayOf =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every(check);

const recordOf =
  (check: Check): Check =>
  (value) =>
    isObject(value) && Object.values(value).every(check);

/** The fields of the merged config, with the check each must pass and what it expects. */
const fields: ReadonlyArray<readonly [path: string, check: Check, expected: string]> = [
  ["icons", arrayOf((value) => typeof value === "string"), "an array of strings"],
  ["collections", arrayOf((value) => typeof value === "string"), "an array of strings"],
  ["watch", (value) => typeof value === "boolean", "a boolean"],
  ["requireConfigFile", (value) => typeof value === "boolean", "a boolean"],
  ["plugins", arrayOf(isFunction), "an array of functions"],
  ["loaders", recordOf(isFunction), "an object of functions"],
  ["network", isObject, "an object"],
  ["network.retries", (value) => Number.isInteger(value) && (value as number) >= 0, "a non-negative integer"],
  ["network.timeout", (value) => typeof value === "number" && value > 0, "a positive number"],
  [
    "logger",
    (value) => isObject(value) && isFunction(value.info) && isFunction(value.warn) && isFunction(value.error),
    "an object with info, warn and error functions",
  ],
];

/** The value at a dotted path, or `undefined` when a parent is missing or not an object. */
const valueAt = (config: Record<string, unknown>, path: string) =>
  path
    .split(".")
    .reduce<unknown>((value, key) => (isObject(value) ? value[key] : undefined), config);

/**
 * Check the shape of the merged config. Missing fields pass; unknown keys are ignored.
 * Fails with `InvalidConfigError` for the first field of the wrong type.
 */
export const validateConfig = (config: unknown): Effect.Effect<void, InvalidConfigError> => {
  if (!isObject(config)) {
    return Effect.fail(new InvalidConfigError({ path: "config", expected: "an object" }));
  }

  for (const [path, check, expected] of fields) {
    const value = valueAt(config, path);

    if (value !== undefined && !check(value)) {
      return Effect.fail(new InvalidConfigError({ path, expected }));
    }
  }

  return Effect.void;
};
