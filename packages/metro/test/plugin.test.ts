import { setTimeout as sleep } from "node:timers/promises";
import type { IntermediateConfigT } from "metro-config";
import { describe, expect, it, vi } from "vitest";
import {
  captureConsole,
  createProject,
  fakeIconify,
  trackUnhandledRejections,
  useFakeIconify,
} from "@monicon/test-utils";
import { withMonicon } from "../src";

const metroConfig = {} as IntermediateConfigT;

const waitFor = (check: () => string, text: string) =>
  vi.waitFor(() => expect(check()).toContain(text), { timeout: 5_000 });

describe("metro plugin", () => {
  useFakeIconify();

  it("returns the metro config unchanged", async () => {
    captureConsole();
    await createProject();
    expect(withMonicon(metroConfig)).toBe(metroConfig);
  });

  it("logs a failed generation without rejecting", async () => {
    const output = captureConsole();
    const unhandledRejections = trackUnhandledRejections();
    await createProject();
    fakeIconify.state.failStatus = 502;

    withMonicon(metroConfig, { icons: ["mdi:home"] });

    await waitFor(output.errors, "status 502");
    await sleep(100);
    expect(unhandledRejections).not.toHaveBeenCalled();
  });

  it("watches the config when the config file sets watch: true", async () => {
    const output = captureConsole();
    await createProject({
      "monicon.config.js":
        'module.exports = { icons: ["mdi:home"], watch: true };',
    });

    withMonicon(metroConfig);

    await waitFor(output.logs, "Watching for config changes");
  });

  it("watches the config in development", async () => {
    const output = captureConsole();
    vi.stubEnv("NODE_ENV", "development");
    await createProject({
      "monicon.config.js": 'module.exports = { icons: ["mdi:home"] };',
    });

    withMonicon(metroConfig);

    await waitFor(output.logs, "Watching for config changes");
  });
});
