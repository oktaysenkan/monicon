import { describe, expect, it } from "@effect/vitest";
import { inspect } from "node:util";
import { ConfigFileNotFoundError } from "./config-file-not-found-error";
import { ConfigLoadError } from "./config-load-error";
import { FileWriteError } from "./file-write-error";
import { IconSetFetchError } from "./icon-set-fetch-error";
import { InvalidConfigError } from "./invalid-config-error";
import { InvalidIconNameError } from "./invalid-icon-name-error";
import { LoaderError } from "./loader-error";
import { PluginError } from "./plugin-error";

const errors = [
  new ConfigFileNotFoundError(),
  new ConfigLoadError({ filepath: "/app/monicon.config.ts", cause: "boom" }),
  new FileWriteError({ path: "/app/icons/home.svg", cause: "boom" }),
  new IconSetFetchError({
    url: "https://api.iconify.design/mdi.json",
    status: 503,
  }),
  new InvalidConfigError({
    path: "icons",
    reason: "Expected an array of strings",
  }),
  new InvalidIconNameError({ input: "home" }),
  new LoaderError({ loader: "local", cause: "boom" }),
  new PluginError({ plugin: "a", hook: "generate", cause: "boom" }),
];

describe("Monicon errors", () => {
  it.each(errors.map((error) => [error._tag, error] as const))(
    "names %s after its tag",
    (_tag, error) => {
      expect(error.name).toBe(error._tag);
    },
  );

  // Effect prints tagged errors as their fields only
  it.each(errors.map((error) => [error._tag, error] as const))(
    "prints %s in Node as an Error, with its message and stack",
    (_tag, error) => {
      const [firstLine, secondLine] = inspect(error).split("\n");

      expect(firstLine).toBe(`${error._tag}: ${error.message}`);
      expect(secondLine).toMatch(/^\s+at /);
    },
  );

  it("gives each error the message its class describes", () => {
    const error = new IconSetFetchError({
      url: "https://api.iconify.design/mdi.json",
      status: 503,
    });

    expect(error.message).toBe(
      'Request to "https://api.iconify.design/mdi.json" failed with status 503.',
    );
    expect(error.stack).toContain(error.message);
  });

  // Vite prefixes the plugin's name to the message of an error a plugin throws
  it("lets code that reports the error rewrite its message", () => {
    const error = new ConfigLoadError({
      filepath: "/app/monicon.config.ts",
      cause: "boom",
    });

    error.message = `[plugin vite-monicon] ${error.message}`;

    expect(error.message).toBe(
      '[plugin vite-monicon] Unable to load the config file "/app/monicon.config.ts". boom',
    );
  });
});
