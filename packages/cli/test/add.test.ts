import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createProject } from "@monicon/test-utils";

const cli = path.resolve(__dirname, "../dist/index.cjs");
const fakeIconify = require.resolve("@monicon/test-utils/fake-iconify");
const plugins = require.resolve("@monicon/core/plugins");

const run = (cwd: string, args: string[]) =>
  new Promise<{ code: number | null; stdout: string; stderr: string }>(
    (resolve) => {
      execFile(
        process.execPath,
        ["-r", fakeIconify, cli, ...args],
        {
          cwd,
          env: { ...process.env, MONICON_FAKE_FETCH: "1" },
          timeout: 20_000,
          encoding: "utf8",
        },
        (error, stdout, stderr) =>
          resolve({ code: error ? (error.code as number) : 0, stdout, stderr }),
      );
    },
  );

const packageJson = (dependencies: Record<string, string> = {}) =>
  JSON.stringify({ name: "app", dependencies });

describe("monicon add", () => {
  it("writes the icons as React components in a React project, without creating a config file", async () => {
    const project = await createProject({
      "package.json": packageJson({ react: "^19.0.0" }),
    });

    const { code, stdout } = await run(project.path, [
      "add",
      "mdi:home",
      "lucide:check",
    ]);

    expect(code).toBe(0);
    expect(
      await project.readFile("src/components/icons/mdi/home.tsx", "utf8"),
    ).toContain("<svg");
    expect(await project.exists("src/components/icons/lucide/check.tsx")).toBe(
      true,
    );
    expect(stdout).toContain(path.join("src/components/icons/mdi/home.tsx"));
    expect((await fs.readdir(project.path)).sort()).toEqual([
      "package.json",
      "src",
    ]);
  });

  it("ignores the project's config file: its icons and plugins, clean included", async () => {
    const config = `module.exports = {
      icons: ["mdi:account"],
      plugins: [
        require(${JSON.stringify(plugins)}).clean({ patterns: ["src/components/icons"] }),
        require(${JSON.stringify(plugins)}).svg({ outputPath: "out" }),
      ],
    };`;
    const project = await createProject({
      "package.json": packageJson({ react: "^19.0.0" }),
      "monicon.config.js": config,
      "src/components/icons/mdi/account.tsx": "// added before",
    });

    const { code } = await run(project.path, ["add", "mdi:home"]);

    expect(code).toBe(0);
    expect(await project.exists("src/components/icons/mdi/home.tsx")).toBe(
      true,
    );
    expect(await project.exists("src/components/icons/mdi/account.tsx")).toBe(
      true,
    );
    expect(await project.exists("out")).toBe(false);
    expect(await project.readFile("monicon.config.js", "utf8")).toBe(config);
  });

  it.each([
    [{ "react-native": "0.76.0", react: "18.3.1" }, "mdi/home.tsx", "SvgXml"],
    [{ "@builder.io/qwik": "^1.9.1" }, "mdi/home.tsx", "component$"],
    [{ vue: "^3.5.0" }, "mdi/home.vue", "<template>"],
    [{ svelte: "^5.0.0" }, "mdi/home.svelte", "<svg"],
    [{}, "mdi/home.svg", "<svg"],
  ])(
    "picks the format from the dependencies %j",
    async (dependencies, file, content) => {
      const project = await createProject({
        "package.json": packageJson(dependencies),
      });

      const { code } = await run(project.path, ["add", "mdi:home"]);

      expect(code).toBe(0);
      expect(
        await project.readFile(`src/components/icons/${file}`, "utf8"),
      ).toContain(content);
    },
  );

  it("writes SVG files when the project has no package.json", async () => {
    const project = await createProject();

    const { code } = await run(project.path, ["add", "mdi:home"]);

    expect(code).toBe(0);
    expect(await project.exists("src/components/icons/mdi/home.svg")).toBe(
      true,
    );
  });

  it("uses --format and --output over the defaults", async () => {
    const project = await createProject({
      "package.json": packageJson({ react: "^19.0.0" }),
    });

    const { code } = await run(project.path, [
      "add",
      "mdi:home",
      "--format",
      "vue",
      "--output",
      "app/icons",
    ]);

    expect(code).toBe(0);
    expect(await project.exists("app/icons/mdi/home.vue")).toBe(true);
    expect(await project.exists("src")).toBe(false);
  });

  it("adds the icons that exist and exits with code 1 naming the ones that don't", async () => {
    const project = await createProject();

    const { code, stderr } = await run(project.path, [
      "add",
      "mdi:home",
      "mdi:not-an-icon",
      "nope:home",
    ]);

    expect(code).toBe(1);
    expect(await project.exists("src/components/icons/mdi/home.svg")).toBe(
      true,
    );
    expect(stderr).toContain(
      "[Monicon] Some icons could not be added: mdi:not-an-icon, nope:home",
    );
  });

  it("exits with code 1 for an unknown format", async () => {
    const project = await createProject();

    const { code, stderr } = await run(project.path, [
      "add",
      "mdi:home",
      "--format",
      "angular",
    ]);

    expect(code).toBe(1);
    expect(stderr).toContain(
      '[Monicon] Unknown format "angular". Use one of: react, native, qwik, vue, svelte, svg.',
    );
    expect(await project.exists("src")).toBe(false);
  });

  it("exits with code 1 for an icon name without a prefix", async () => {
    const project = await createProject();

    const { code, stderr } = await run(project.path, ["add", "home"]);

    expect(code).toBe(1);
    expect(stderr).toContain(
      '[Monicon] Invalid icon format: home. Expected format: "prefix:name"',
    );
  });

  it("exits with code 1 and the usage when no icon is given", async () => {
    const project = await createProject();

    const { code, stderr } = await run(project.path, ["add"]);

    expect(code).toBe(1);
    expect(stderr).toContain(
      "[Monicon] Name the icons to add, for example: monicon add mdi:home",
    );
  });
});

describe("monicon", () => {
  it("exits with code 1 for an argument no command takes, with no stack trace", async () => {
    const project = await createProject();

    const { code, stderr } = await run(project.path, ["generate", "mdi:home"]);

    expect(code).toBe(1);
    expect(stderr).toContain(
      "[Monicon] Unused args: `mdi:home`. Run `monicon --help` for usage.",
    );
    expect(stderr).not.toContain("    at ");
  });
});
