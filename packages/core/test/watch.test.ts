import { setTimeout as sleep } from "node:timers/promises";
import { describe, expect, it, vi } from "vitest";
import {
  captureConsole,
  createProject,
  trackUnhandledRejections,
  useFakeIconify,
} from "@monicon/test-utils";
import { bootstrap } from "../src";
import { svg } from "../src/plugins";

const config = (icons: string[]) => `module.exports = { icons: ${JSON.stringify(icons)} };`;

const waitFor = (check: () => Promise<boolean>) =>
  vi.waitFor(async () => expect(await check()).toBe(true), { timeout: 10_000, interval: 50 });

describe("bootstrap watch mode", () => {
  useFakeIconify();

  it("is off by default", async () => {
    const output = captureConsole();
    const project = await createProject({ "monicon.config.js": config(["mdi:home"]) });

    await bootstrap({ plugins: [svg({ outputPath: "out" })] });
    await sleep(300);
    expect(await project.exists("out/mdi/home.svg")).toBe(true);

    await project.writeFile("monicon.config.js", config(["mdi:home", "mdi:account"]));
    await sleep(1000);

    expect(output.logs()).not.toContain("Watching for config changes");
    expect(await project.exists("out/mdi/account.svg")).toBe(false);
  });

  it("keeps the options passed to bootstrap() when the config file changes", async () => {
    captureConsole();
    const project = await createProject({ "monicon.config.js": config(["mdi:home"]) });

    await bootstrap({ watch: true, plugins: [svg({ outputPath: "inline-out" })] });
    await sleep(300);
    expect(await project.exists("inline-out/mdi/home.svg")).toBe(true);

    await project.writeFile("monicon.config.js", config(["mdi:home", "mdi:account"]));

    await waitFor(() => project.exists("inline-out/mdi/account.svg"));
  });

  it("logs an invalid config file and applies the next valid one", async () => {
    const output = captureConsole();
    const unhandledRejections = trackUnhandledRejections();
    const project = await createProject({ "monicon.config.js": config(["mdi:home"]) });

    await bootstrap({ watch: true, plugins: [svg({ outputPath: "out" })] });
    await sleep(300);

    await project.writeFile("monicon.config.js", 'module.exports = { icons: ["mdi:home" ');
    await waitFor(async () => output.errors().includes("Failed to apply the config change"));
    expect(output.errors()).toContain("SyntaxError");

    await project.writeFile("monicon.config.js", config(["mdi:home", "mdi:account"]));
    await waitFor(() => project.exists("out/mdi/account.svg"));

    expect(unhandledRejections).not.toHaveBeenCalled();
  });

  it("logs a failed regeneration and keeps the generated icons", async () => {
    const output = captureConsole();
    const unhandledRejections = trackUnhandledRejections();
    const project = await createProject({ "monicon.config.js": config(["mdi:home"]) });

    await bootstrap({ watch: true, plugins: [svg({ outputPath: "out" })] });
    await sleep(300);

    await project.writeFile("monicon.config.js", config(["not-a-valid-icon"]));
    await waitFor(async () => output.errors().includes("Invalid icon format"));

    expect(unhandledRejections).not.toHaveBeenCalled();
    expect(await project.readFile("out/mdi/home.svg", "utf8")).toContain("<svg");
  });
});
