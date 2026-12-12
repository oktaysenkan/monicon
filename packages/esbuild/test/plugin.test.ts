import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import * as esbuild from "esbuild";
import semver from "semver";
import { generic } from "@monicon/core/plugins";
import {
  captureConsole,
  createProject,
  fakeIconify,
  useFakeIconify,
} from "@monicon/test-utils";
import { monicon } from "../src";

const buildOptions = (cwd: string): esbuild.BuildOptions => ({
  absWorkingDir: cwd,
  entryPoints: ["src/index.js"],
  bundle: true,
  write: false,
  logLevel: "silent",
  plugins: [
    monicon({
      icons: ["mdi:home"],
      plugins: [
        generic({
          outputPath: "src/icons",
          extension: "js",
          content: (icon) => `export default ${JSON.stringify(icon.svg)};`,
        }),
      ],
    }),
  ],
});

const entry = {
  "src/index.js": 'import home from "./icons/mdi/home.js";\nconsole.log(home);',
};

describe("esbuild plugin", () => {
  useFakeIconify();

  it("doesn't watch the config during a one-shot build", async () => {
    const output = captureConsole();
    const project = await createProject(entry);

    const result = await esbuild.build(buildOptions(project.path));

    expect(result.errors).toEqual([]);
    expect(output.logs()).not.toContain("Watching for config changes");
  });

  it("generates the icons once for all rebuilds of a context", async () => {
    captureConsole();
    const project = await createProject(entry);

    const ctx = await esbuild.context(buildOptions(project.path));
    onTestFinished(() => ctx.dispose());

    for (let i = 0; i < 3; i++) await ctx.rebuild();

    expect(fakeIconify.state.calls).toHaveLength(1);
  });
});

describe("esbuild plugin shutdown", () => {
  useFakeIconify();

  it("stops watching the config when the context is disposed", async () => {
    captureConsole();
    const config = (icons: string[]) =>
      `module.exports = { icons: ${JSON.stringify(icons)} };`;
    const project = await createProject({
      ...entry,
      "monicon.config.js": config(["mdi:home"]),
    });

    const ctx = await esbuild.context({
      ...buildOptions(project.path),
      plugins: [
        monicon({
          watch: true,
          plugins: [
            generic({
              outputPath: "src/icons",
              extension: "js",
              content: (icon) => `export default ${JSON.stringify(icon.svg)};`,
            }),
          ],
        }),
      ],
    });

    await ctx.rebuild();
    await new Promise((resolve) => setTimeout(resolve, 300));
    await ctx.dispose();

    await project.writeFile(
      "monicon.config.js",
      config(["mdi:home", "mdi:account"]),
    );
    await new Promise((resolve) => setTimeout(resolve, 1000));

    expect(await project.exists("src/icons/mdi/account.js")).toBe(false);
  });
});

describe("package.json", () => {
  const { peerDependencies } = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8"),
  );

  it.each(["0.17.19", "0.21.5", "0.25.0", "0.28.2"])(
    "supports esbuild %s",
    (version) => {
      expect(semver.satisfies(version, peerDependencies.esbuild)).toBe(true);
    },
  );
});
