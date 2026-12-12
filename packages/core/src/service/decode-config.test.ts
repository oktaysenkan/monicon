import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { decodeConfig } from "./decode-config";

const logger = { info: () => {}, warn: () => {}, error: () => {} };

describe("decodeConfig", () => {
  it.effect("accepts a complete valid config", () =>
    decodeConfig({
      icons: ["mdi:home"],
      collections: ["mdi"],
      watch: true,
      configFile: "required",
      plugins: [() => ({})],
      loaders: { local: () => ({}) },
      network: { retries: 0, timeout: 500 },
      logger,
    }),
  );

  it.effect("accepts an empty config and ignores unknown keys", () =>
    decodeConfig({ unknown: 1 }),
  );

  it.effect("accepts a field set to undefined", () =>
    decodeConfig({ watch: undefined, network: { timeout: undefined } }),
  );

  it.effect("accepts a logger that is a class instance", () => {
    class Logger {
      info() {}
      warn() {}
      error() {}
    }

    return decodeConfig({ logger: new Logger() });
  });

  it.effect.each([
    [{ icons: "mdi:home" }, "icons", "Expected an array of strings"],
    [{ icons: ["mdi:home", 1] }, "icons.1", "Expected string"],
    [{ collections: [null] }, "collections.0", "Expected string"],
    [{ watch: "yes" }, "watch", "Expected a boolean"],
    [
      { configFile: true },
      "configFile",
      'Expected "optional", "required" or "ignored"',
    ],
    [{ plugins: [{}] }, "plugins.0", "Expected a function"],
    [{ plugins: () => ({}) }, "plugins", "Expected an array of functions"],
    [{ loaders: [() => ({})] }, "loaders", "Expected an object of functions"],
    [{ loaders: { local: "icons" } }, "loaders.local", "Expected a function"],
    [{ network: 3 }, "network", "Expected an object"],
    [
      { network: { retries: -1 } },
      "network.retries",
      "Expected a non-negative integer",
    ],
    [{ network: { retries: 1.5 } }, "network.retries", "Expected an integer"],
    [
      { network: { timeout: 0 } },
      "network.timeout",
      "Expected a positive number",
    ],
    [
      { network: { timeout: "1s" } },
      "network.timeout",
      "Expected a positive number",
    ],
    [
      { network: { timeout: Infinity } },
      "network.timeout",
      "Expected a finite number",
    ],
    [
      { logger: console.log },
      "logger",
      "Expected an object with info, warn and error functions",
    ],
    [
      { logger: { info: () => {}, warn: () => {} } },
      "logger.error",
      "Expected a function",
    ],
  ] as const)("rejects %j", ([config, path, reason]) =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(decodeConfig(config));

      expect(error).toMatchObject({ _tag: "InvalidConfigError", path, reason });
      expect(error.message).toBe(`Invalid config at "${path}": ${reason}.`);
    }),
  );

  it.effect("rejects a config that isn't an object", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(decodeConfig("mdi:home"));

      expect(error).toMatchObject({ path: "", reason: "Expected object" });
      expect(error.message).toBe("Invalid config: Expected object.");
    }),
  );
});
