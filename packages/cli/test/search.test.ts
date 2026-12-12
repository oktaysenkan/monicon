import { execFile } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createProject } from "@monicon/test-utils";

const cli = path.resolve(__dirname, "../dist/index.cjs");
const fakeIconify = require.resolve("@monicon/test-utils/fake-iconify");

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

const lines = (stdout: string) => stdout.trim().split("\n");

describe("monicon search", () => {
  it("prints the names of the icons that match, one per line and nothing else", async () => {
    const project = await createProject();

    const { code, stdout } = await run(project.path, [
      "search",
      "home",
      "--prefix",
      "mdi",
      "--limit",
      "100",
    ]);

    expect(code).toBe(0);
    expect(lines(stdout)).toContain("mdi:home");
    expect(lines(stdout).every((line) => /^mdi:[a-z0-9-]+$/.test(line))).toBe(
      true,
    );
  });

  it("prints 32 icons at most by default, and --limit icons when set", async () => {
    const project = await createProject();

    expect(
      lines((await run(project.path, ["search", "a"])).stdout),
    ).toHaveLength(32);
    expect(
      lines((await run(project.path, ["search", "a", "-l", "3"])).stdout),
    ).toHaveLength(3);
  });

  it("doesn't read the config file", async () => {
    const project = await createProject({
      "monicon.config.js": "module.exports = { icons: [",
    });

    const { code } = await run(project.path, ["search", "home"]);

    expect(code).toBe(0);
  });

  it("exits with code 1 when nothing matches", async () => {
    const project = await createProject();

    const { code, stdout, stderr } = await run(project.path, [
      "search",
      "home",
      "--prefix",
      "not-a-collection",
    ]);

    expect(code).toBe(1);
    expect(stdout).toBe("");
    expect(stderr).toContain('[Monicon] No icons match "home".');
  });

  it("exits with code 1 and the usage when no query is given", async () => {
    const project = await createProject();

    const { code, stderr } = await run(project.path, ["search"]);

    expect(code).toBe(1);
    expect(stderr).toContain(
      "[Monicon] Name what to search for, for example: monicon search home",
    );
  });

  it.each(["0", "1.5", "many"])(
    "exits with code 1 for --limit %s",
    async (limit) => {
      const project = await createProject();

      const { code, stderr } = await run(project.path, [
        "search",
        "home",
        "--limit",
        limit,
      ]);

      expect(code).toBe(1);
      expect(stderr).toContain(
        `[Monicon] --limit must be a positive whole number, not "${limit}".`,
      );
    },
  );
});
