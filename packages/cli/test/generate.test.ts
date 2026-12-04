import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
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
      env: { ...process.env, MONICON_FAKE_FETCH: "1", MONICON_PRINT_FETCHES: "1" },
      timeout: 20_000,
      encoding: "utf8",
    }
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
