import { execFile, spawn } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it, vi } from "vitest";
import { createProject } from "@monicon/test-utils";

const cli = path.resolve(__dirname, "../dist/index.cjs");
const fakeIconify = require.resolve("@monicon/test-utils/fake-iconify");
const plugins = require.resolve("@monicon/core/plugins");

const generate = async (cwd: string) => {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ["-r", fakeIconify, cli, "generate"],
    {
      cwd,
      env: {
        ...process.env,
        MONICON_FAKE_FETCH: "1",
        MONICON_PRINT_FETCHES: "1",
      },
      timeout: 20_000,
      encoding: "utf8",
    },
  );

  return JSON.parse(stdout.match(/^FETCHES (.*)$/m)?.[1] ?? "[]") as string[];
};

describe("monicon generate", () => {
  it("generates the icons and exits, even when the config file sets watch: true", async () => {
    const project = await createProject({
      "monicon.config.js": `module.exports = {
        icons: ["mdi:home"],
        collections: ["ei"],
        watch: true,
        plugins: [require(${JSON.stringify(plugins)}).svg({ outputPath: "out" })],
      };`,
    });

    const fetches = await generate(project.path);

    expect(await project.exists("out/mdi/home.svg")).toBe(true);
    expect(fetches).toHaveLength(2);
    expect(new Set(fetches).size).toBe(2);
  });
});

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

describe("monicon generate failures", () => {
  it("exits with code 1 and the 2.x message when there is no config file", async () => {
    const project = await createProject();

    const { code, stderr } = await run(project.path, ["generate"]);

    expect(code).toBe(1);
    expect(stderr).toContain(
      "[Monicon] No config file found, please create a config file (monicon.config.ts).",
    );
  });

  it("prints the error message and exits with code 1 when generation fails", async () => {
    const project = await createProject({
      "monicon.config.js": 'module.exports = { icons: ["home"] };',
    });

    const { code, stderr } = await run(project.path, ["generate"]);

    expect(code).toBe(1);
    expect(stderr).toContain(
      '[Monicon] Invalid icon format: home. Expected format: "prefix:name"',
    );
  });
});

describe("monicon generate --watch", () => {
  it("stops watching and exits with code 0 on Ctrl+C", async () => {
    const project = await createProject({
      "monicon.config.js": `module.exports = {
        icons: ["mdi:home"],
        plugins: [require(${JSON.stringify(plugins)}).svg({ outputPath: "out" })],
      };`,
    });

    const child = spawn(
      process.execPath,
      ["-r", fakeIconify, cli, "generate", "--watch"],
      {
        cwd: project.path,
        env: { ...process.env, MONICON_FAKE_FETCH: "1" },
      },
    );

    const exited = new Promise<number | null>((resolve) =>
      child.once("exit", (code) => resolve(code)),
    );

    await vi.waitFor(
      async () => expect(await project.exists("out/mdi/home.svg")).toBe(true),
      {
        timeout: 15_000,
        interval: 100,
      },
    );

    child.kill("SIGINT");

    expect(await exited).toBe(0);
  });
});
