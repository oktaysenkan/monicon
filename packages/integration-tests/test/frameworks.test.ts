import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { describeExit, sleep, waitUntil } from "../src/app-process";
import { ExampleApp } from "../src/example-app";
import { frameworks } from "../src/frameworks";
import {
  CONFIG_CHANGE_FAILED,
  FIRST_GENERATION_RETRY,
  ICONIFY_DOWN,
  MONICON_ERROR,
} from "./patterns";

/** What the debugger plugin in each example's config logs once the icons are written */
const ICONS_WRITTEN = /\[Debugger Plugin\] After write files/;

/** Request `url` until the server answers, to make a dev server compile the page */
const requestWhenUp = async (url: string) => {
  const deadline = Date.now() + 120_000;

  while (Date.now() < deadline) {
    const answered = await fetch(url).then(
      () => true,
      () => false,
    );

    if (answered) return;

    await sleep(500);
  }
};

describe.each(frameworks)("$name", (framework) => {
  const example = new ExampleApp(framework);

  beforeAll(() => example.save());
  afterEach(() => {
    example.killAll();
    example.resetConfig();
    example.network.setIconify("up");
  });
  afterAll(() => example.restore());

  /** Start the dev server on a clean icon folder and wait for its first generation */
  const startDev = async () => {
    example.removeIcons();

    const app = example.start(framework.dev);

    if (framework.devPage) void requestWhenUp(framework.devPage);

    const firstGeneration = await app.waitForOutput(ICONS_WRITTEN);

    // Remix's dev server runs a second Vite server, whose generation cleans the folder again
    await waitUntil(
      () => example.missingIcons().length === 0,
      30_000,
      "the icons to be generated",
    );

    return { app, firstGeneration };
  };

  /**
   * Run the build on a clean icon folder, until it exits by itself. A failed prebuild stops it, as
   * `&&` does in the app's build script.
   */
  const build = async () => {
    example.removeIcons();

    if (framework.prebuild) {
      const prebuild = example.start(framework.prebuild);
      const exit = describeExit(await prebuild.waitForExit(120_000));

      if (exit !== "exit code 0") return { app: prebuild, exit };
    }

    const app = example.start(framework.build);
    const exit = await app.waitForExit(240_000);

    return { app, exit: describeExit(exit) };
  };

  it("build: generates the icons, then exits by itself", async () => {
    const { app, exit } = await build();

    expect(exit, app.output.slice(-6000)).toBe("exit code 0");
    expect(app.output).toMatch(ICONS_WRITTEN);
    expect(app.output).not.toMatch(MONICON_ERROR);
    expect(example.missingIcons()).toEqual([]);
  });

  // A second build reads the first one's caches, such as webpack's persistent cache in Next.js
  it("build: builds again over the first build's output and cache", async () => {
    expect((await build()).exit).toBe("exit code 0");

    const { app, exit } = await build();

    expect(exit, app.output.slice(-6000)).toBe("exit code 0");
    expect(app.output).not.toMatch(MONICON_ERROR);
    expect(example.missingIcons()).toEqual([]);
  });

  it("build: fails, without hanging, when Iconify is down", async () => {
    example.network.setIconify("down");

    const { app, exit } = await build();

    expect(exit, app.output.slice(-6000)).not.toBe("exit code 0");
    expect(app.output).toMatch(ICONIFY_DOWN);
  });

  it("dev: regenerates the icons when the config file changes", async () => {
    const { app, firstGeneration } = await startDev();

    example.addIconToConfig("mdi:star");

    await waitUntil(
      () => example.missingIcons().length === 0,
      30_000,
      `mdi:star to be generated. The app's output:\n${app.output.slice(firstGeneration)}`,
    );

    expect(app.output).not.toMatch(MONICON_ERROR);
  });

  it("dev: keeps the icons and the watch through a failed regeneration", async () => {
    const { app, firstGeneration } = await startDev();
    const icons = example.configuredIcons();

    example.network.setIconify("down");
    example.addIconToConfig("mdi:star");

    const failure = await app.waitForOutput(CONFIG_CHANGE_FAILED, {
      from: firstGeneration,
    });

    expect(app.output.slice(firstGeneration)).toMatch(ICONIFY_DOWN);
    expect(example.missingIcons(icons)).toEqual([]);

    example.network.setIconify("up");
    example.addIconToConfig("mdi:heart");

    await waitUntil(
      () => example.missingIcons().length === 0,
      30_000,
      `mdi:star and mdi:heart to be generated. The app's output:\n${app.output.slice(failure)}`,
    );
  });

  // Core tries a failed request again after 5s, doubling the wait up to a minute
  it("dev: starts while Iconify is down, then generates the icons once it is back", async () => {
    example.removeIcons();
    example.network.setIconify("down");

    const app = example.start(framework.dev);

    if (framework.devPage) void requestWhenUp(framework.devPage);

    const failure = await app.waitForOutput(FIRST_GENERATION_RETRY);

    expect(app.output).toMatch(ICONIFY_DOWN);
    expect(example.missingIcons()).toEqual(example.configuredIcons());

    example.network.setIconify("up");

    await waitUntil(
      () => example.missingIcons().length === 0,
      90_000,
      `the icons to be generated. The app's output:\n${app.output.slice(failure)}`,
    );
    expect(app.isGroupRunning()).toBe(true);
  });

  it.each(["SIGTERM", "SIGINT"] as const)(
    "dev: every process of the app exits on %s",
    async (signal) => {
      const { app, firstGeneration } = await startDev();

      app.signalAll(signal);

      await app.waitForExit(20_000);
      await waitUntil(
        () => !app.isGroupRunning(),
        10_000,
        "the processes the app started to exit",
      );

      expect(app.output.slice(firstGeneration)).not.toMatch(MONICON_ERROR);
    },
  );
});
