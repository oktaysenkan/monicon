import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import semver from "semver";
import { build, createServer, resolveConfig, type Rollup } from "vite";
import { generic } from "@monicon/core/plugins";
import {
  captureConsole,
  createProject,
  fakeIconify,
  useFakeIconify,
} from "@monicon/test-utils";
import { monicon } from "../src";

/** The plugin, writing the icons as JS modules so the build fails if they don't exist yet */
const moniconWith = (icons: string[]) =>
  monicon({
    icons,
    plugins: [
      generic({
        outputPath: "src/icons",
        extension: "js",
        content: (icon) => `export default ${JSON.stringify(icon.svg)};`,
      }),
    ],
  });

const entry = (module: string) =>
  `import icon from "./icons/${module}.js";\nconsole.log(icon);`;

/** Build `src/index.js` as a library and return the bundled code */
const bundle = async (root: string, plugin: ReturnType<typeof monicon>) => {
  const result = (await build({
    root,
    logLevel: "silent",
    configFile: false,
    plugins: [plugin],
    build: {
      write: false,
      lib: {
        entry: path.join(root, "src/index.js"),
        formats: ["es"],
        fileName: "out",
      },
    },
  })) as Rollup.RollupOutput[];

  return result[0].output
    .map((chunk) => ("code" in chunk ? chunk.code : ""))
    .join("\n");
};

describe("vite plugin", () => {
  useFakeIconify();

  it("uses the options of each plugin instance", async () => {
    captureConsole();
    const project = await createProject({ "src/index.js": entry("mdi/home") });

    await bundle(project.path, moniconWith(["mdi:home"]));

    await project.writeFile("src/index.js", entry("mdi/account"));
    await bundle(project.path, moniconWith(["mdi:account"]));

    expect(await project.exists("src/icons/mdi/account.js")).toBe(true);
  });

  it("bundles the freshly generated icons, not outdated ones on disk", async () => {
    captureConsole();
    const project = await createProject({
      "src/index.js": entry("mdi/home"),
      "src/icons/mdi/home.js": 'export default "outdated";',
    });
    fakeIconify.state.delayMs = 500;

    const code = await bundle(project.path, moniconWith(["mdi:home"]));

    expect(code).not.toContain("outdated");
    expect(code).toContain("<svg");
  });

  it("leaves server.fs.allow unchanged", async () => {
    const project = await createProject();
    const config = {
      root: project.path,
      configFile: false as const,
      logLevel: "silent" as const,
    };

    const without = await resolveConfig(config, "serve");
    const withPlugin = await resolveConfig(
      { ...config, plugins: [monicon()] },
      "serve",
    );

    expect(withPlugin.server.fs.allow).toEqual(without.server.fs.allow);
  });
});

describe("package.json", () => {
  const { peerDependencies } = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8"),
  );

  it.each(["4.5.0", "5.4.0", "6.0.2", "7.0.0", "8.4.1"])(
    "supports vite %s",
    (version) => {
      expect(semver.satisfies(version, peerDependencies.vite)).toBe(true);
    },
  );
});

describe("vite plugin shutdown", () => {
  useFakeIconify();

  it("stops watching the config when the dev server closes", async () => {
    captureConsole();
    const config = (icons: string[]) =>
      `module.exports = { icons: ${JSON.stringify(icons)} };`;
    const project = await createProject({
      "src/index.js": entry("mdi/home"),
      "monicon.config.js": config(["mdi:home"]),
    });

    const server = await createServer({
      root: project.path,
      logLevel: "silent",
      configFile: false,
      server: { middlewareMode: true, watch: null },
      plugins: [
        monicon({
          watch: true,
          plugins: [
            generic({
              outputPath: "src/icons",
              extension: "js",
              content: (icon) => icon.svg,
            }),
          ],
        }),
      ],
    });

    await server.pluginContainer.resolveId(
      "./icons/mdi/home.js",
      path.join(project.path, "src/index.js"),
    );
    expect(await project.exists("src/icons/mdi/home.js")).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 300));

    await server.close();

    await project.writeFile(
      "monicon.config.js",
      config(["mdi:home", "mdi:account"]),
    );
    await new Promise((resolve) => setTimeout(resolve, 1000));

    expect(await project.exists("src/icons/mdi/account.js")).toBe(false);
  });
});
