import { setTimeout as sleep } from "node:timers/promises";
import { describe, expect, it } from "vitest";
import {
  captureConsole,
  createProject,
  fakeIconify,
  useFakeIconify,
} from "@monicon/test-utils";
import { createIntegration } from "../src";
import { svg } from "../src/plugins";

const config = (icons: string[]) =>
  `module.exports = { icons: ${JSON.stringify(icons)} };`;

describe("createIntegration", () => {
  useFakeIconify();

  it("shares one running start between callers", async () => {
    captureConsole();
    await createProject();
    const integration = createIntegration({
      icons: ["mdi:home"],
      plugins: [svg({ outputPath: "out" })],
    });

    const [first, second] = await Promise.all([
      integration.start(),
      integration.start(),
    ]);

    expect(first).toBe(second);
    expect(await integration.start()).toBe(first);
    expect(fakeIconify.state.calls).toHaveLength(1);
  });

  it("lets the next call try again after a failed start", async () => {
    captureConsole();
    const project = await createProject();
    const integration = createIntegration({
      icons: ["mdi:home"],
      network: { retries: 0 },
      plugins: [svg({ outputPath: "out" })],
    });
    fakeIconify.state.failStatus = 502;
    fakeIconify.state.failTimes = 1;

    await expect(integration.start()).rejects.toMatchObject({
      name: "IconSetFetchError",
    });
    await expect(integration.start()).resolves.toBeDefined();

    expect(await project.exists("out/mdi/home.svg")).toBe(true);
  });

  it("lets the user's options win over the integration's defaults", async () => {
    const output = captureConsole();
    await createProject();

    await createIntegration({ watch: false }).start({ watch: true });

    expect(output.logs()).not.toContain("Watching for config changes");
  });

  it("stop() stops watching, and does nothing before a start", async () => {
    captureConsole();
    const project = await createProject({
      "monicon.config.js": config(["mdi:home"]),
    });
    const integration = createIntegration({
      plugins: [svg({ outputPath: "out" })],
    });

    await integration.stop();
    await integration.start({ watch: true });
    await sleep(300);
    await integration.stop();

    await project.writeFile("monicon.config.js", config(["mdi:account"]));
    await sleep(1000);

    expect(await project.exists("out/mdi/account.svg")).toBe(false);
  });
});
