import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { describeExit, waitUntil } from "../src/app-process";
import { TempProject } from "../src/temp-project";
import { ICONIFY_DOWN, MONICON_ERROR, WATCHING } from "./patterns";

/**
 * A build script on esbuild's API, as a project without a CLI for it writes one. With `--watch` it
 * rebuilds on changes and disposes of its context on SIGTERM, which ends the process once nothing
 * else keeps it running.
 */
const buildScript = `import * as esbuild from "esbuild";
import { monicon } from "@monicon/esbuild";
import { svg } from "@monicon/core/plugins";

const watch = process.argv.includes("--watch");

const options = {
  entryPoints: ["src/index.js"],
  bundle: true,
  outfile: "dist/out.js",
  loader: { ".svg": "text" },
  logLevel: "info",
  plugins: [monicon({ icons: JSON.parse(process.env.ICONS), plugins: [svg({ outputPath: "icons" })], watch })],
};

if (watch) {
  const context = await esbuild.context(options);

  await context.watch();
  process.once("SIGTERM", () => context.dispose());
} else {
  await esbuild.build(options);
}
`;

// The entry imports an icon, so the build fails unless Monicon writes it before esbuild bundles
const newProject = () =>
  new TempProject({
    "package.json": '{ "type": "module" }',
    "build.mjs": buildScript,
    "src/index.js":
      'import home from "../icons/mdi/home.svg";\nconsole.log(home);\n',
  });

describe("esbuild", () => {
  let project: TempProject;

  afterEach(() => project.dispose());

  const run = (icons: string[], ...args: string[]) =>
    project.start({
      bin: path.join(project.dir, "build.mjs"),
      args,
      env: { ICONS: JSON.stringify(icons) },
    });

  it("build: generates the icons before bundling them, then exits by itself", async () => {
    project = newProject();

    const app = run(["mdi:home"]);

    expect(describeExit(await app.waitForExit(60_000)), app.output).toBe(
      "exit code 0",
    );
    expect(project.read("dist/out.js")).toContain("<svg");
    expect(app.output).not.toMatch(MONICON_ERROR);
  });

  it("build: fails with the error when Iconify is down", async () => {
    project = newProject();
    project.network.setIconify("down");

    const app = run(["mdi:home"]);

    expect(describeExit(await app.waitForExit(60_000)), app.output).not.toBe(
      "exit code 0",
    );
    expect(app.output).toMatch(ICONIFY_DOWN);
  });

  it("watch: regenerates when the config changes, and exits once the context is disposed", async () => {
    project = newProject();
    project.write(
      "monicon.config.json",
      JSON.stringify({ icons: ["mdi:home"] }),
    );

    // The icons come from the config file alone, which the watch reads again
    const app = run([], "--watch");
    await app.waitForOutput(WATCHING);
    await waitUntil(
      () => project.exists("dist/out.js"),
      30_000,
      "the first build",
    );

    project.write(
      "monicon.config.json",
      JSON.stringify({ icons: ["mdi:home", "mdi:account"] }),
    );
    await waitUntil(
      () => project.exists("icons/mdi/account.svg"),
      30_000,
      "mdi:account to be generated",
    );

    app.signalAll("SIGTERM");

    expect(describeExit(await app.waitForExit(10_000)), app.output).toBe(
      "exit code 0",
    );
  });
});
