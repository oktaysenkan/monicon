import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Checks on the published output; run them after `yarn build`. */

const dist = path.resolve(__dirname, "../dist");

const read = (file: string) => fs.readFileSync(path.join(dist, file), "utf8");

/** Effect's runtime registers its type ids under this prefix, minified or not */
const EFFECT_RUNTIME_MARKER = "~effect/";

const declarationFiles = () =>
  fs
    .readdirSync(dist, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.d\.m?ts$/.test(file));

describe("published output", () => {
  it("bundles the Effect runtime into the main entry", () => {
    expect(read("index.cjs")).toContain(EFFECT_RUNTIME_MARKER);
    expect(read("index.mjs")).toContain(EFFECT_RUNTIME_MARKER);
  });

  it.each(["plugins/index.cjs", "plugins/index.mjs"])("keeps Effect out of %s", (file) => {
    expect(read(file)).not.toContain(EFFECT_RUNTIME_MARKER);
  });

  // Loaders may use Result, which brings Cause and Exit but no fibers or scopes
  it.each(["loaders/index.cjs", "loaders/index.mjs"])(
    "keeps the Effect runtime out of %s",
    (file) => {
      const markers = new Set(read(file).match(/~effect\/[\w/]+/g));

      expect(markers).toContain("~effect/Result");
      expect(markers).not.toContain("~effect/Fiber");
      expect(markers).not.toContain("~effect/Scope");
      expect(markers).not.toContain("~effect/Layer");
      expect(markers).not.toContain("~effect/Schedule");
    }
  );

  it("has no @monicon/core/utils entry", () => {
    expect(fs.existsSync(path.join(dist, "utils"))).toBe(false);
  });

  it("never refers to effect in a type declaration", () => {
    const files = declarationFiles();

    expect(files.length).toBeGreaterThan(0);

    const referringToEffect = files.filter((file) =>
      /(from|import\()\s*["']effect(\/[^"']*)?["']/.test(read(file))
    );

    expect(referringToEffect).toEqual([]);
  });

  it("doesn't need effect to be installed", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8")
    );

    expect(pkg.dependencies?.effect).toBeUndefined();
    expect(pkg.peerDependencies?.effect).toBeUndefined();
  });

  it("loads the CJS main entry without require(esm)", () => {
    const output = execFileSync(
      process.execPath,
      [
        "--no-experimental-require-module",
        "-e",
        `const core = require(${JSON.stringify(path.join(dist, "index.cjs"))});
        console.log(typeof core.bootstrap, typeof core.isMoniconError, typeof core.createIntegration);`,
      ],
      { encoding: "utf8" }
    ).trim();

    expect(output).toBe("function function function");
  });
});
