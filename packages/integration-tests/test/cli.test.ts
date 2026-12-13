import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { describeExit, repoRoot, waitUntil } from "../src/app-process";
import { TempProject } from "../src/temp-project";
import {
  CONFIG_CHANGE_FAILED,
  FIRST_GENERATION_RETRY,
  ICONIFY_DOWN,
  MONICON_ERROR,
  WATCHING,
} from "./patterns";

/** The `monicon` binary of the CLI package */
const monicon = path.join(repoRoot, "packages/cli/dist/index.cjs");

const config = (
  icons: string[],
) => `import { svg } from "@monicon/core/plugins";

export default {
  icons: ${JSON.stringify(icons)},
  plugins: [svg({ outputPath: "icons" })],
};
`;

describe("CLI", () => {
  let project: TempProject;

  afterEach(() => project.dispose());

  const generate = (...args: string[]) =>
    project.start({ bin: monicon, args: ["generate", ...args] });

  it("generate: writes the icons, then exits with code 0", async () => {
    project = new TempProject({
      "monicon.config.ts": config(["mdi:home", "lucide:heart"]),
    });

    const app = generate();

    expect(describeExit(await app.waitForExit(60_000)), app.output).toBe(
      "exit code 0",
    );
    expect(project.exists("icons/mdi/home.svg")).toBe(true);
    expect(project.exists("icons/lucide/heart.svg")).toBe(true);
    expect(app.output).not.toMatch(MONICON_ERROR);
  });

  it("generate: exits with code 1 and the error when Iconify is down", async () => {
    project = new TempProject({ "monicon.config.ts": config(["mdi:home"]) });
    project.network.setIconify("down");

    const app = generate();

    expect(describeExit(await app.waitForExit(60_000)), app.output).toBe(
      "exit code 1",
    );
    expect(app.output).toMatch(ICONIFY_DOWN);
  });

  it("generate: exits with code 1 when there is no config file", async () => {
    project = new TempProject({ "package.json": '{ "name": "no-config" }' });

    const app = generate();

    expect(describeExit(await app.waitForExit(60_000)), app.output).toBe(
      "exit code 1",
    );
    expect(app.output).toMatch(/\[Monicon\] No config file found/);
  });

  it("generate --watch: regenerates when the config changes, through a failed regeneration", async () => {
    project = new TempProject({ "monicon.config.ts": config(["mdi:home"]) });

    const app = generate("--watch");
    const watching = await app.waitForOutput(WATCHING);
    await waitUntil(
      () => project.exists("icons/mdi/home.svg"),
      30_000,
      "the first generation",
    );

    project.network.setIconify("down");
    project.write("monicon.config.ts", config(["mdi:home", "mdi:account"]));
    await app.waitForOutput(CONFIG_CHANGE_FAILED, { from: watching });

    project.network.setIconify("up");
    project.write("monicon.config.ts", config(["mdi:home", "lucide:heart"]));
    await waitUntil(
      () => project.exists("icons/lucide/heart.svg"),
      30_000,
      "lucide:heart to be generated",
    );

    expect(project.exists("icons/mdi/home.svg")).toBe(true);
  });

  it("generate --watch: starts while Iconify is down, then generates the icons once it is back", async () => {
    project = new TempProject({ "monicon.config.ts": config(["mdi:home"]) });
    project.network.setIconify("down");

    const app = generate("--watch");
    await app.waitForOutput(FIRST_GENERATION_RETRY);

    expect(app.output).toMatch(ICONIFY_DOWN);
    project.network.setIconify("up");

    await waitUntil(
      () => project.exists("icons/mdi/home.svg"),
      90_000,
      "mdi:home to be generated",
    );
    expect(app.isGroupRunning()).toBe(true);
  });

  it.each(["SIGINT", "SIGTERM"] as const)(
    "generate --watch: stops watching and exits with code 0 on %s",
    async (signal) => {
      project = new TempProject({ "monicon.config.ts": config(["mdi:home"]) });

      const app = generate("--watch");
      await app.waitForOutput(WATCHING);
      await waitUntil(
        () => project.exists("icons/mdi/home.svg"),
        30_000,
        "the first generation",
      );

      app.signalAll(signal);

      expect(describeExit(await app.waitForExit(10_000)), app.output).toBe(
        "exit code 0",
      );
    },
  );
});
