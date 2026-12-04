import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createProject } from "@monicon/test-utils";
import { loadConfigFile } from "../src/utils";

const utilsEntry = path.resolve(__dirname, "../dist/utils/index.cjs");

const loadInSubprocess = (cwd: string, flags: string[]) =>
  execFileSync(
    process.execPath,
    [
      ...flags,
      "-e",
      `(async () => {
        const { config } = await require(${JSON.stringify(utilsEntry)}).loadConfigFile();
        console.log(JSON.stringify(config.icons));
      })();`,
    ],
    { cwd, encoding: "utf8" }
  ).trim();

const withoutRequireEsm = ["--no-experimental-require-module", "--no-experimental-detect-module"];

describe("loadConfigFile", () => {
  it("loads monicon.config.mjs without require(esm)", async () => {
    const project = await createProject({
      "monicon.config.mjs": 'export default { icons: ["mdi:home"] };',
    });

    expect(loadInSubprocess(project.path, withoutRequireEsm)).toBe('["mdi:home"]');
  });

  it('loads an ESM monicon.config.js in a "type": "module" package without require(esm)', async () => {
    const project = await createProject({
      "package.json": '{ "type": "module" }',
      "monicon.config.js": 'export default { icons: ["mdi:home"] };',
    });

    expect(loadInSubprocess(project.path, withoutRequireEsm)).toBe('["mdi:home"]');
  });

  it("loads monicon.config.ts", async () => {
    await createProject({
      "monicon.config.ts": 'export default { icons: ["mdi:account"] as string[] };',
    });

    expect((await loadConfigFile()).config.icons).toEqual(["mdi:account"]);
  });

  it("loads monicon.config.ts without leaving a compiled file behind", async () => {
    const project = await createProject({
      "monicon.config.ts": 'export default { icons: ["mdi:account"] as string[] };',
    });
    const projectPath = await fs.realpath(project.path);

    await loadConfigFile();

    const cachedFiles = Object.keys(createRequire(import.meta.url).cache).filter((file) =>
      file.startsWith(projectPath)
    );

    expect(cachedFiles).toEqual([]);
    expect(await fs.readdir(projectPath)).toEqual(["monicon.config.ts"]);
  });
});
