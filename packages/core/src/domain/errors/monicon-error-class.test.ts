import { describe, expect, it } from "vitest";
import { ConfigLoadError } from "./config-load-error";
import { IconSetFetchError } from "./icon-set-fetch-error";

describe("MoniconErrorClass", () => {
  it("gives each error the message its class describes", () => {
    const error = new IconSetFetchError({ url: "https://api.iconify.design/mdi.json", status: 503 });

    expect(error.message).toBe('Request to "https://api.iconify.design/mdi.json" failed with status 503.');
    expect(error.stack).toContain(error.message);
  });

  // Vite prefixes the plugin's name to the message of an error a plugin throws
  it("lets code that reports the error rewrite its message", () => {
    // Typed as Error: the getter makes `message` read-only to TypeScript, not to JavaScript
    const error: Error = new ConfigLoadError({ filepath: "/app/monicon.config.ts", cause: "boom" });

    error.message = `[plugin vite-monicon] ${error.message}`;

    expect(error.message).toBe(
      '[plugin vite-monicon] Unable to load the config file "/app/monicon.config.ts". boom'
    );
  });
});
