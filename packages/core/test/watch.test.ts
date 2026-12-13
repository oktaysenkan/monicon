import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import {
  captureConsole,
  createProject,
  fakeIconify,
  trackUnhandledRejections,
  useFakeIconify,
} from "@monicon/test-utils";
import { bootstrap as bootstrapOnce, type MoniconConfig } from "../src";
import { svg } from "../src/plugins";
import { configFormats, configPath } from "./config-formats";

const config = (icons: string[]) =>
  `module.exports = { icons: ${JSON.stringify(icons)} };`;

/** bootstrap(), stopping it when the test finishes */
const bootstrap = async (options: MoniconConfig) => {
  const handle = await bootstrapOnce(options);

  onTestFinished(() => handle.stop());

  return handle;
};

const builtEntry = (entry: string) => path.resolve(__dirname, "../dist", entry);

/** bootstrap() in watch mode from the build, in a new Node.js process, until the test finishes */
const watchInSubprocess = (cwd: string) => {
  const child = spawn(
    process.execPath,
    [
      "--require",
      require.resolve("@monicon/test-utils/fake-iconify"),
      "-e",
      `require(${JSON.stringify(builtEntry("index.cjs"))}).bootstrap({
        watch: true,
        plugins: [require(${JSON.stringify(builtEntry("plugins/index.cjs"))}).svg({ outputPath: "out" })],
        logger: { info() {}, warn() {}, error() {} },
      });`,
    ],
    { cwd, env: { ...process.env, MONICON_FAKE_FETCH: "1" }, stdio: "ignore" },
  );

  onTestFinished(() => void child.kill());
};

const waitFor = (check: () => Promise<boolean>) =>
  vi.waitFor(async () => expect(await check()).toBe(true), {
    timeout: 10_000,
    interval: 50,
  });

describe("bootstrap watch mode", () => {
  useFakeIconify();

  it("is off by default", async () => {
    const output = captureConsole();
    const project = await createProject({
      "monicon.config.js": config(["mdi:home"]),
    });

    await bootstrap({ plugins: [svg({ outputPath: "out" })] });
    await sleep(300);
    expect(await project.exists("out/mdi/home.svg")).toBe(true);

    await project.writeFile(
      "monicon.config.js",
      config(["mdi:home", "mdi:account"]),
    );
    await sleep(1000);

    expect(output.logs()).not.toContain("Watching for config changes");
    expect(await project.exists("out/mdi/account.svg")).toBe(false);
  });

  it("starts while Iconify is down, then generates the icons once it is back", async () => {
    const output = captureConsole();
    const project = await createProject({
      "monicon.config.js": config(["mdi:home"]),
    });
    fakeIconify.state.failStatus = 503;

    await bootstrap({
      watch: true,
      network: { retries: 0 },
      plugins: [svg({ outputPath: "out" })],
    });

    expect(output.errors()).toContain(
      "Failed to generate the icons. Retrying in 5s.",
    );
    expect(output.errors()).toContain("failed with status 503");
    fakeIconify.state.failStatus = undefined;

    await waitFor(() => project.exists("out/mdi/home.svg"));
  }, 15_000);

  it("starts with an invalid icon in the config file, and applies its fix", async () => {
    const output = captureConsole();
    const project = await createProject({
      "monicon.config.js": config(["home"]),
    });

    await bootstrap({ watch: true, plugins: [svg({ outputPath: "out" })] });
    expect(output.errors()).toContain("Failed to generate the icons.");
    await sleep(300);

    await project.writeFile("monicon.config.js", config(["mdi:home"]));

    await waitFor(() => project.exists("out/mdi/home.svg"));
  });

  it("rejects when the first generation fails and nothing would try it again", async () => {
    captureConsole();
    await createProject();

    await expect(
      bootstrap({
        watch: true,
        icons: ["home"],
        plugins: [svg({ outputPath: "out" })],
      }),
    ).rejects.toMatchObject({ name: "InvalidIconNameError" });
  });

  it("keeps the options passed to bootstrap() when the config file changes", async () => {
    captureConsole();
    const project = await createProject({
      "monicon.config.js": config(["mdi:home"]),
    });

    await bootstrap({
      watch: true,
      plugins: [svg({ outputPath: "inline-out" })],
    });
    await sleep(300);
    expect(await project.exists("inline-out/mdi/home.svg")).toBe(true);

    await project.writeFile(
      "monicon.config.js",
      config(["mdi:home", "mdi:account"]),
    );

    await waitFor(() => project.exists("inline-out/mdi/account.svg"));
  });

  // Editors such as Vim and many IDEs write a new file, then rename it over the old one
  it("applies a config saved atomically, renamed over the old file", async () => {
    captureConsole();
    const project = await createProject({
      "monicon.config.js": config(["mdi:home"]),
    });

    await bootstrap({ watch: true, plugins: [svg({ outputPath: "out" })] });
    await sleep(300);

    await project.writeFile(
      "monicon.config.js.tmp",
      config(["mdi:home", "mdi:account"]),
    );
    await fs.rename(
      path.join(project.path, "monicon.config.js.tmp"),
      path.join(project.path, "monicon.config.js"),
    );
    await waitFor(() => project.exists("out/mdi/account.svg"));

    // The watch follows the new file, not the one it replaced
    await project.writeFile(
      "monicon.config.js",
      config(["mdi:home", "lucide:heart"]),
    );
    await waitFor(() => project.exists("out/lucide/heart.svg"));
  });

  // A save truncates the file before it writes the new content. Reading it in between found an
  // empty or partial config, and the change event of the write could be dropped (seen on Linux)
  it("reads a config file once it is fully written", async () => {
    const output = captureConsole();
    const project = await createProject({
      "monicon.config.json": JSON.stringify({ icons: ["mdi:home"] }),
    });

    await bootstrap({ watch: true, plugins: [svg({ outputPath: "out" })] });
    await sleep(300);

    const edited = JSON.stringify({ icons: ["mdi:home", "mdi:account"] });
    const file = await fs.open(
      path.join(project.path, "monicon.config.json"),
      "w",
    );
    await file.write(edited.slice(0, 10));
    await sleep(20);
    await file.write(edited.slice(10));
    await file.close();

    await waitFor(() => project.exists("out/mdi/account.svg"));
    expect(output.errors()).not.toContain("Failed to apply the config change");
  });

  it("applies a config change made during the first generation", async () => {
    captureConsole();
    const project = await createProject({
      "monicon.config.js": config(["mdi:home"]),
    });

    fakeIconify.state.delayMs = 500;
    const started = bootstrap({
      watch: true,
      plugins: [svg({ outputPath: "out" })],
    });

    await waitFor(async () => fakeIconify.state.calls.length > 0);
    await project.writeFile(
      "monicon.config.js",
      config(["mdi:home", "mdi:account"]),
    );
    await started;

    await waitFor(() => project.exists("out/mdi/account.svg"));
  });

  // Each format reads the edited file: Node.js, for one, keeps an ES module require(esm) loaded.
  // An ES module config is watched from the build, in Node.js itself: vitest answers the import()
  // of the code under test from its own module cache, whatever the query that busts Node's
  it.each(configFormats)("reads an edited $file again", async (format) => {
    captureConsole();
    const project = await createProject(format.files(["mdi:home"]));

    if (format.esModule) watchInSubprocess(project.path);
    else
      await bootstrap({ watch: true, plugins: [svg({ outputPath: "out" })] });

    await waitFor(() => project.exists("out/mdi/home.svg"));
    await sleep(300);

    const edited = format.files(["mdi:home", "mdi:account"]);
    await project.writeFile(configPath(format), edited[configPath(format)]);

    await waitFor(() => project.exists("out/mdi/account.svg"));
  });

  it("logs an invalid config file and applies the next valid one", async () => {
    const output = captureConsole();
    const unhandledRejections = trackUnhandledRejections();
    const project = await createProject({
      "monicon.config.js": config(["mdi:home"]),
    });

    await bootstrap({ watch: true, plugins: [svg({ outputPath: "out" })] });
    await sleep(300);

    await project.writeFile(
      "monicon.config.js",
      'module.exports = { icons: ["mdi:home" ',
    );
    await waitFor(async () =>
      output.errors().includes("Failed to apply the config change"),
    );
    expect(output.errors()).toContain("SyntaxError");

    await project.writeFile(
      "monicon.config.js",
      config(["mdi:home", "mdi:account"]),
    );
    await waitFor(() => project.exists("out/mdi/account.svg"));

    expect(unhandledRejections).not.toHaveBeenCalled();
  });

  it("logs a failed regeneration and keeps the generated icons", async () => {
    const output = captureConsole();
    const unhandledRejections = trackUnhandledRejections();
    const project = await createProject({
      "monicon.config.js": config(["mdi:home"]),
    });

    await bootstrap({ watch: true, plugins: [svg({ outputPath: "out" })] });
    await sleep(300);

    await project.writeFile("monicon.config.js", config(["not-a-valid-icon"]));
    await waitFor(async () => output.errors().includes("Invalid icon format"));

    expect(unhandledRejections).not.toHaveBeenCalled();
    expect(await project.readFile("out/mdi/home.svg", "utf8")).toContain(
      "<svg",
    );
  });

  it("cancels a generation that is still downloading when the config changes again", async () => {
    captureConsole();
    const project = await createProject({
      "monicon.config.js": config(["mdi:home"]),
    });

    await bootstrap({ watch: true, plugins: [svg({ outputPath: "out" })] });
    await sleep(300);

    fakeIconify.state.hang = true;
    await project.writeFile("monicon.config.js", config(["mdi:account"]));
    await waitFor(async () =>
      fakeIconify.state.calls.some((url) => url.includes("account")),
    );

    fakeIconify.state.hang = false;
    await project.writeFile("monicon.config.js", config(["lucide:heart"]));
    await waitFor(() => project.exists("out/lucide/heart.svg"));

    expect(fakeIconify.state.aborted).toEqual([
      expect.stringContaining("icons=account"),
    ]);
    expect(await project.exists("out/mdi/account.svg")).toBe(false);
  });

  it("lets a generation that reached beforeWriteFiles finish before the next one", async () => {
    captureConsole();
    const project = await createProject({
      "monicon.config.js": config(["mdi:home"]),
    });
    const events: string[] = [];
    let releaseBeforeWrite = () => {};

    const plugin = () => ({
      name: "slow-write",
      generate: () => [],
      beforeWriteFiles: () => {
        events.push("beforeWriteFiles");
        // The first regeneration waits in beforeWriteFiles until released
        const isFirstRegeneration =
          events.filter((event) => event === "beforeWriteFiles").length === 2;
        return isFirstRegeneration
          ? new Promise<void>((resolve) => (releaseBeforeWrite = resolve))
          : undefined;
      },
      afterWriteFiles: () => void events.push("afterWriteFiles"),
    });

    await bootstrap({
      watch: true,
      plugins: [plugin, svg({ outputPath: "out" })],
    });
    await sleep(300);

    await project.writeFile("monicon.config.js", config(["mdi:account"]));
    await waitFor(async () => events.length === 3);

    await project.writeFile("monicon.config.js", config(["lucide:heart"]));
    await sleep(300);
    releaseBeforeWrite();

    await waitFor(() => project.exists("out/lucide/heart.svg"));
    expect(await project.exists("out/mdi/account.svg")).toBe(true);
    expect(events).toEqual([
      "beforeWriteFiles",
      "afterWriteFiles",
      "beforeWriteFiles",
      "afterWriteFiles",
      "beforeWriteFiles",
      "afterWriteFiles",
    ]);
  });

  it("stops regenerating after stop()", async () => {
    const output = captureConsole();
    const project = await createProject({
      "monicon.config.js": config(["mdi:home"]),
    });

    const handle = await bootstrap({
      watch: true,
      plugins: [svg({ outputPath: "out" })],
    });
    await sleep(300);

    await handle.stop();
    await project.writeFile(
      "monicon.config.js",
      config(["mdi:home", "mdi:account"]),
    );
    await sleep(1000);

    expect(output.logs()).not.toContain("Config updated");
    expect(await project.exists("out/mdi/account.svg")).toBe(false);
  });
});
