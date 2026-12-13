import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  captureConsole,
  createProject,
  useFakeIconify,
} from "@monicon/test-utils";
import { bootstrap, type Icon, type MoniconConfig } from "../src";
import { configFormats } from "./config-formats";

const mainEntry = path.resolve(__dirname, "../dist/index.cjs");
const fakeIconify = require.resolve("@monicon/test-utils/fake-iconify");

/** Run bootstrap() from the built CJS entry in a new Node.js process; print the generated icon names */
const iconsInSubprocess = (cwd: string, flags: string[]) =>
  execFileSync(
    process.execPath,
    [
      ...flags,
      "--require",
      fakeIconify,
      "-e",
      `(async () => {
        let names;
        const capture = () => ({ icons }) => ({ name: "capture", generate: () => ((names = icons.map((icon) => icon.name)), []) });
        await require(${JSON.stringify(mainEntry)}).bootstrap({ plugins: [capture()], logger: { info() {}, warn() {}, error() {} } });
        console.log(JSON.stringify(names));
      })();`,
    ],
    { cwd, encoding: "utf8", env: { ...process.env, MONICON_FAKE_FETCH: "1" } },
  ).trim();

const withoutRequireEsm = [
  "--no-experimental-require-module",
  "--no-experimental-detect-module",
];

/** The icons bootstrap() generates, in this process */
const generatedIcons = async (options?: MoniconConfig) => {
  let icons: Icon[] = [];

  await bootstrap({
    ...options,
    plugins: [
      (payload) => (
        (icons = payload.icons), { name: "capture", generate: () => [] }
      ),
    ],
  });

  return icons.map((icon) => icon.name);
};

describe("loading the config file", () => {
  useFakeIconify();

  it("loads monicon.config.mjs without require(esm)", async () => {
    const project = await createProject({
      "monicon.config.mjs": 'export default { icons: ["mdi:home"] };',
    });

    expect(iconsInSubprocess(project.path, withoutRequireEsm)).toBe(
      '["mdi:home"]',
    );
  });

  it('loads an ESM monicon.config.js in a "type": "module" package without require(esm)', async () => {
    const project = await createProject({
      "package.json": '{ "type": "module" }',
      "monicon.config.js": 'export default { icons: ["mdi:home"] };',
    });

    expect(iconsInSubprocess(project.path, withoutRequireEsm)).toBe(
      '["mdi:home"]',
    );
  });

  it.each(configFormats)("loads $file", async (format) => {
    captureConsole();
    await createProject(format.files(["mdi:home", "mdi:account"]));

    expect(await generatedIcons()).toEqual(["mdi:home", "mdi:account"]);
  });

  it("loads monicon.config.ts", async () => {
    captureConsole();
    await createProject({
      "monicon.config.ts":
        'export default { icons: ["mdi:account"] as string[] };',
    });

    expect(await generatedIcons()).toEqual(["mdi:account"]);
  });

  it("loads monicon.config.ts without leaving a compiled file behind", async () => {
    captureConsole();
    const project = await createProject({
      "monicon.config.ts":
        'export default { icons: ["mdi:account"] as string[] };',
    });
    const projectPath = await fs.realpath(project.path);

    await generatedIcons();

    const cachedFiles = Object.keys(
      createRequire(import.meta.url).cache,
    ).filter((file) => file.startsWith(projectPath));

    expect(cachedFiles).toEqual([]);
    expect(await fs.readdir(projectPath)).toEqual(["monicon.config.ts"]);
  });

  it("rejects with ConfigLoadError when the config file can't be loaded", async () => {
    captureConsole();
    const project = await createProject({
      "monicon.config.js": 'module.exports = { icons: ["mdi:home" ',
    });

    await expect(bootstrap()).rejects.toMatchObject({
      name: "ConfigLoadError",
      filepath: path.join(await fs.realpath(project.path), "monicon.config.js"),
      cause: expect.objectContaining({ name: "SyntaxError" }),
    });
  });

  it("rejects with InvalidConfigError naming a field of the wrong type", async () => {
    captureConsole();
    await createProject({
      "monicon.config.js": 'module.exports = { icons: "mdi:home" };',
    });

    const error = await bootstrap().catch((error: unknown) => error);

    expect(error).toMatchObject({
      name: "InvalidConfigError",
      path: "icons",
      reason: "Expected an array of strings",
    });
    expect((error as Error).message).toBe(
      'Invalid config at "icons": Expected an array of strings.',
    );
  });

  it("rejects with ConfigFileNotFoundError when a config file is required and missing", async () => {
    const output = captureConsole();
    await createProject();

    await expect(bootstrap({ configFile: "required" })).rejects.toMatchObject({
      name: "ConfigFileNotFoundError",
      message: expect.stringContaining("No config file found"),
    });
    expect(output.logs()).not.toContain("Starting icon generation");
  });

  it('loads the config file with configFile: "required"', async () => {
    captureConsole();
    await createProject({
      "monicon.config.js": 'module.exports = { icons: ["mdi:account"] };',
    });

    expect(await generatedIcons({ configFile: "required" })).toEqual([
      "mdi:account",
    ]);
  });

  it("generates without a config file by default", async () => {
    captureConsole();
    await createProject();

    await expect(bootstrap({ icons: ["mdi:home"] })).resolves.toBeDefined();
  });

  it('ignores the config file with configFile: "ignored"', async () => {
    captureConsole();
    await createProject({
      "monicon.config.js": 'module.exports = { icons: ["mdi:account"] };',
    });

    expect(
      await generatedIcons({ configFile: "ignored", icons: ["mdi:home"] }),
    ).toEqual(["mdi:home"]);
  });

  it('doesn\'t load a broken config file with configFile: "ignored"', async () => {
    captureConsole();
    await createProject({
      "monicon.config.js": 'module.exports = { icons: ["mdi:home" ',
    });

    expect(
      await generatedIcons({ configFile: "ignored", icons: ["mdi:home"] }),
    ).toEqual(["mdi:home"]);
  });
});
