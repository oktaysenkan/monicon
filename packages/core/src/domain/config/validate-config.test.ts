import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { validateConfig } from "./validate-config";

const errorFor = (config: unknown) => Effect.runPromise(Effect.flip(validateConfig(config)));

const logger = { info: () => {}, warn: () => {}, error: () => {} };

describe("validateConfig", () => {
  it("accepts a complete valid config", async () => {
    await expect(
      Effect.runPromise(
        validateConfig({
          icons: ["mdi:home"],
          collections: ["mdi"],
          watch: true,
          requireConfigFile: false,
          plugins: [() => ({})],
          loaders: { local: () => ({}) },
          network: { retries: 0, timeout: 500 },
          logger,
        })
      )
    ).resolves.toBeUndefined();
  });

  it("accepts an empty config and ignores unknown keys", async () => {
    await expect(Effect.runPromise(validateConfig({ unknown: 1 }))).resolves.toBeUndefined();
  });

  it("accepts a logger that is a class instance", async () => {
    class Logger {
      info() {}
      warn() {}
      error() {}
    }

    await expect(Effect.runPromise(validateConfig({ logger: new Logger() }))).resolves.toBeUndefined();
  });

  it.each([
    [{ icons: "mdi:home" }, "icons", "an array of strings"],
    [{ icons: ["mdi:home", 1] }, "icons", "an array of strings"],
    [{ collections: [null] }, "collections", "an array of strings"],
    [{ watch: "yes" }, "watch", "a boolean"],
    [{ requireConfigFile: 1 }, "requireConfigFile", "a boolean"],
    [{ plugins: [{}] }, "plugins", "an array of functions"],
    [{ plugins: () => ({}) }, "plugins", "an array of functions"],
    [{ loaders: [() => ({})] }, "loaders", "an object of functions"],
    [{ loaders: { local: "icons" } }, "loaders", "an object of functions"],
    [{ network: 3 }, "network", "an object"],
    [{ network: { retries: -1 } }, "network.retries", "a non-negative integer"],
    [{ network: { retries: 1.5 } }, "network.retries", "a non-negative integer"],
    [{ network: { timeout: 0 } }, "network.timeout", "a positive number"],
    [{ network: { timeout: "1s" } }, "network.timeout", "a positive number"],
    [{ logger: console.log }, "logger", "an object with info, warn and error functions"],
    [{ logger: { info: () => {}, warn: () => {} } }, "logger", "an object with info, warn and error functions"],
  ])("rejects %j", async (config, path, expected) => {
    const error = await errorFor(config);

    expect(error).toMatchObject({ _tag: "InvalidConfigError", path, expected });
    expect(error.message).toBe(`Invalid config: "${path}" must be ${expected}.`);
  });

  it("rejects a config that isn't an object", async () => {
    expect(await errorFor("mdi:home")).toMatchObject({ path: "config", expected: "an object" });
  });
});
