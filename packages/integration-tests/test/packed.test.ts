import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { describeExit, repoRoot } from "../src/app-process";
import { TempProject } from "../src/temp-project";
import { MONICON_ERROR } from "./patterns";

/** The published packages, with the entry points their `exports` offer */
const packages: Record<string, string[]> = {
  core: ["@monicon/core", "@monicon/core/plugins", "@monicon/core/loaders"],
  cli: [],
  vite: ["@monicon/vite"],
  rollup: ["@monicon/rollup"],
  webpack: ["@monicon/webpack"],
  rspack: ["@monicon/rspack"],
  esbuild: ["@monicon/esbuild"],
  nuxt: ["@monicon/nuxt"],
  metro: ["@monicon/metro"],
};

/** The version of a package these tests use, to install the same one */
const repoVersion = (name: string) =>
  JSON.parse(
    fs.readFileSync(
      path.join(import.meta.dirname, "../node_modules", name, "package.json"),
      "utf8",
    ),
  ).version as string;

const run = (command: string, args: string[], cwd: string) => {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });

  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} failed:\n${result.stdout}\n${result.stderr}`,
    );
  }

  return result.stdout;
};

const icons = JSON.stringify(["mdi:home"]);
const svgPlugin = (folder: string) => `svg({ outputPath: "${folder}" })`;

/** The entry of each bundler's build: it imports the icon, so it builds only if Monicon wrote it */
const entry = (folder: string, suffix = "") =>
  `import home from "../${folder}/mdi/home.svg${suffix}";\nconsole.log(home);\n`;

/** One folder per tool, none with a config file, so each uses only its own options */
const files: Record<string, string> = {
  "cli/monicon.config.ts": `import { svg } from "@monicon/core/plugins";\n\nexport default { icons: ${icons}, plugins: [${svgPlugin("icons")}] };\n`,

  "vite/src/index.js": entry("icons", "?raw"),
  "vite/build.mjs": `import { build } from "vite";
import monicon from "@monicon/vite";
import { svg } from "@monicon/core/plugins";

await build({
  root: import.meta.dirname,
  configFile: false,
  logLevel: "warn",
  plugins: [monicon({ icons: ${icons}, plugins: [${svgPlugin("icons")}] })],
  build: { outDir: "dist", lib: { entry: "src/index.js", formats: ["es"], fileName: "out" } },
});
`,

  "rollup/src/index.js": entry("icons"),
  "rollup/build.mjs": `import fs from "node:fs";
import { rollup } from "rollup";
import monicon from "@monicon/rollup";
import { svg } from "@monicon/core/plugins";

const svgAsText = {
  name: "svg-as-text",
  transform: (code, id) => (id.endsWith(".svg") ? \`export default \${JSON.stringify(code)};\` : null),
};

const bundle = await rollup({
  input: "src/index.js",
  plugins: [monicon({ icons: ${icons}, plugins: [${svgPlugin("icons")}] }), svgAsText],
});

const { output } = await bundle.generate({ format: "es" });
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/out.js", output[0].code);
await bundle.close();
`,

  "webpack/src/index.js": entry("icons"),
  "webpack/build.cjs": `const path = require("node:path");
const webpack = require("webpack");
const { MoniconPlugin } = require("@monicon/webpack");
const { svg } = require("@monicon/core/plugins");

const compiler = webpack({
  mode: "production",
  context: __dirname,
  entry: "./src/index.js",
  output: { path: path.join(__dirname, "dist"), filename: "out.js" },
  module: { rules: [{ test: /\\.svg$/, type: "asset/source" }] },
  plugins: [new MoniconPlugin({ icons: ${icons}, plugins: [${svgPlugin("icons")}] })],
});

compiler.run((error, stats) => {
  if (error || stats.hasErrors()) {
    console.error(error ?? stats.toString());
    process.exitCode = 1;
  }

  compiler.close(() => {});
});
`,

  "esbuild/src/index.js": entry("icons"),
  "esbuild/build.mjs": `import * as esbuild from "esbuild";
import { monicon } from "@monicon/esbuild";
import { svg } from "@monicon/core/plugins";

await esbuild.build({
  absWorkingDir: import.meta.dirname,
  entryPoints: ["src/index.js"],
  bundle: true,
  outfile: "dist/out.js",
  loader: { ".svg": "text" },
  plugins: [monicon({ icons: ${icons}, plugins: [${svgPlugin("icons")}] })],
});
`,
};

/**
 * A use of each package's API, type checked as a project that installs them would: as an ES
 * module, as CommonJS and through a bundler's resolution. Each has its own types to resolve.
 * CommonJS leaves out the packages whose tool has no CommonJS types: Vite's CommonJS API is
 * deprecated and typed `any`, Rollup's package is Vite's, and Nuxt is ES modules only.
 */
const typeUse = (commonJs: boolean) => {
  const uses: Array<[imports: string, use: string, esModulesOnly?: boolean]> = [
    [
      `import { bootstrap, createIntegration, isMoniconError } from "@monicon/core";`,
      "bootstrap(config).then((handle) => handle.stop()),\n  createIntegration(config).start({ watch: true }),\n  isMoniconError(new Error()),",
    ],
    [
      `import { MoniconPlugin as WebpackPlugin } from "@monicon/webpack";`,
      "new WebpackPlugin(config),",
    ],
    [
      `import { MoniconPlugin as RspackPlugin } from "@monicon/rspack";`,
      "new RspackPlugin(config),",
    ],
    [
      `import { monicon as esbuild } from "@monicon/esbuild";`,
      "esbuild(config).name,",
    ],
    [
      `import { withMonicon } from "@monicon/metro";`,
      "withMonicon(metroConfig, config),",
    ],
    [`import vite from "@monicon/vite";`, "vite(config),", true],
    [`import rollup from "@monicon/rollup";`, "rollup(config),", true],
    [`import nuxt from "@monicon/nuxt";`, "nuxt,", true],
  ];
  const included = uses.filter(
    ([, , esModulesOnly]) => !(commonJs && esModulesOnly),
  );

  return `import type { MoniconConfig } from "@monicon/core";
import { react, svg, type MoniconPluginFunction } from "@monicon/core/plugins";
import { loadJSONCollection } from "@monicon/core/loaders";
${included.map(([imports]) => imports).join("\n")}

const plugins: MoniconPluginFunction[] = [svg({ outputPath: "icons" }), react({ outputPath: "components" })];
// What Metro's or Expo's getDefaultConfig() gives
declare const metroConfig: import("metro-config").MetroConfig;
const config: MoniconConfig = {
  icons: ["mdi:home"],
  plugins,
  loaders: { json: loadJSONCollection("icons.json") },
};

export const uses = [
  ${included.map(([, use]) => use).join("\n  ")}
];
`;
};

const tsconfig = (options: Record<string, string>, include: string) =>
  JSON.stringify({
    compilerOptions: {
      strict: true,
      noEmit: true,
      skipLibCheck: false,
      types: [],
      ...options,
    },
    include: [include],
  });

const typeFiles: Record<string, string> = {
  "types/esm/use.mts": typeUse(false),
  "types/cjs/use.cts": typeUse(true),
  "types/bundler/use.ts": typeUse(false),
  "types/tsconfig.esm.json": tsconfig(
    { module: "node16", moduleResolution: "node16" },
    "esm",
  ),
  "types/tsconfig.cjs.json": tsconfig(
    { module: "node16", moduleResolution: "node16" },
    "cjs",
  ),
  "types/tsconfig.bundler.json": tsconfig(
    { module: "esnext", moduleResolution: "bundler" },
    "bundler",
  ),
};

/**
 * The installed copy of `name`, as `from` resolves it. Every Monicon package exports its
 * `package.json`.
 */
const installedCopy = (name: string, from: string) =>
  path.dirname(
    fs.realpathSync(
      createRequire(path.join(from, "noop.js")).resolve(`${name}/package.json`),
    ),
  );

/**
 * Type errors in the use of the API and in the packages' own types. Not in the types of the tools
 * they build on, such as @nuxt/schema's, which need the rest of that tool installed.
 */
/** The type errors of the fixture and of Monicon's packages, not of the other packages installed */
const typeErrors = (output: string) =>
  output
    .split("\n")
    .filter((line) => / error TS\d+:/.test(line))
    .filter((line) => {
      // Where the error is: its message may name a path in node_modules too
      const file = line.slice(0, line.indexOf("("));

      return !file.includes("node_modules/") || file.includes("@monicon");
    });

/** The packages as npm publishes them, packed once into `packDir` */
let packDir: string;
let tarballs: Record<string, string>;

beforeAll(() => {
  packDir = fs.mkdtempSync(path.join(os.tmpdir(), "monicon-packs-"));

  tarballs = Object.fromEntries(
    Object.keys(packages).map((name) => {
      const folder = path.join(repoRoot, "packages", name);
      // pnpm packs what `pnpm publish` releases: `workspace:` and `catalog:` replaced by versions.
      // It prints the tarball's path last.
      const tarball = run(
        "pnpm",
        ["pack", "--pack-destination", packDir],
        folder,
      )
        .trim()
        .split("\n")
        .at(-1)!;

      return [`@monicon/${name}`, tarball];
    }),
  );
}, 120_000);

afterAll(() => fs.rmSync(packDir, { recursive: true, force: true }));

// Types that resolve only by chance, or not at all, in one of TypeScript's module resolutions
it.each(Object.keys(packages).map((name) => `@monicon/${name}`))(
  "%s: its types are right in every module resolution",
  (name) => {
    // A dependency of this package, which not every package manager hoists to the root
    const attw = path.join(import.meta.dirname, "../node_modules/.bin/attw");

    expect(() =>
      run(attw, [tarballs[name], "--format", "ascii"], repoRoot),
    ).not.toThrow();
  },
);

/**
 * The packed packages, installed into a project outside the repository: what the workspace's
 * hoisted `node_modules` would hide, such as a missing dependency, fails here. pnpm also lets a
 * package see only the dependencies it declares. Needs the network for the packages' dependencies.
 */
describe.each(["npm", "pnpm"] as const)(
  "packed packages, installed with %s",
  (manager) => {
    let project: TempProject;

    beforeAll(() => {
      const dependencies = Object.fromEntries(
        Object.entries(tarballs).map(([name, tarball]) => [
          name,
          `file:${tarball}`,
        ]),
      );

      project = new TempProject(
        {
          "package.json": JSON.stringify({
            name: "packed-app",
            private: true,
            dependencies: {
              ...dependencies,
              vite: repoVersion("vite"),
              rollup: repoVersion("rollup"),
              webpack: repoVersion("webpack"),
              esbuild: repoVersion("esbuild"),
            },
            devDependencies: {
              typescript: repoVersion("typescript"),
              "@types/node": repoVersion("@types/node"),
              // The types of @monicon/metro and @monicon/nuxt use their tool's, which a React Native
              // project has through react-native or Expo and a Nuxt project through nuxt
              "metro-config": repoVersion("metro-config"),
              "@nuxt/schema": repoVersion("@nuxt/schema"),
            },
            // The packages depend on each other by version: use the packed ones, not the published
            ...(manager === "npm"
              ? {
                  overrides: Object.fromEntries(
                    Object.keys(dependencies).map((name) => [name, `$${name}`]),
                  ),
                }
              : { pnpm: { overrides: dependencies } }),
          }),
          ...files,
          ...typeFiles,
        },
        os.tmpdir(),
      );

      if (manager === "npm") {
        run(
          "npm",
          ["install", "--no-audit", "--no-fund", "--loglevel=error"],
          project.dir,
        );
      } else {
        run(
          "npx",
          ["--yes", "pnpm@10", "install", "--reporter=silent"],
          project.dir,
        );
      }
    }, 600_000);

    afterAll(() => project?.dispose());

    const entries = Object.values(packages).flat();

    // Otherwise a package's dependency on another, by version, would install the published one
    it("installs one copy of each package: the packed one", () => {
      const names = Object.keys(packages).map((name) => `@monicon/${name}`);
      const copies = new Map(
        names.map((name) => [name, installedCopy(name, project.dir)]),
      );

      for (const [name, copy] of copies) {
        const built = path.join(
          repoRoot,
          "packages",
          name.slice("@monicon/".length),
          "dist/index.mjs",
        );

        expect(
          fs.readFileSync(path.join(copy, "dist/index.mjs"), "utf8"),
          copy,
        ).toBe(fs.readFileSync(built, "utf8"));

        // Each package resolves the others it depends on to that same copy
        const manifest = JSON.parse(
          fs.readFileSync(path.join(copy, "package.json"), "utf8"),
        );

        for (const dependency of Object.keys(manifest.dependencies ?? {})) {
          if (!copies.has(dependency)) continue;

          expect(
            installedCopy(dependency, copy),
            `${name} -> ${dependency}`,
          ).toBe(copies.get(dependency));
        }
      }
    });

    it.each(entries)("%s loads with require()", (entry) => {
      expect(() =>
        run(
          process.execPath,
          ["-e", `require(${JSON.stringify(entry)})`],
          project.dir,
        ),
      ).not.toThrow();
    });

    // The CommonJS builds bundle the ES-module-only dependencies, so they load without require(esm)
    // too. Not @monicon/nuxt: @nuxt/kit is ES-module-only, like Nuxt, which imports its modules
    it.each(entries.filter((entry) => entry !== "@monicon/nuxt"))(
      "%s loads with require(), without require(esm)",
      (entry) => {
        expect(() =>
          run(
            process.execPath,
            [
              "--no-experimental-require-module",
              "-e",
              `require(${JSON.stringify(entry)})`,
            ],
            project.dir,
          ),
        ).not.toThrow();
      },
    );

    it.each(entries)("%s loads with import()", (entry) => {
      const script = `await import(${JSON.stringify(entry)})`;

      expect(() =>
        run(
          process.execPath,
          ["--input-type=module", "-e", script],
          project.dir,
        ),
      ).not.toThrow();
    });

    it.each(["esm", "cjs", "bundler"])(
      "the API type checks, resolved as %s",
      (resolution) => {
        const tsc = path.join(project.dir, "node_modules/typescript/bin/tsc");
        const result = spawnSync(
          process.execPath,
          [tsc, "-p", `types/tsconfig.${resolution}.json`],
          {
            cwd: project.dir,
            encoding: "utf8",
          },
        );

        expect(typeErrors(result.stdout)).toEqual([]);
      },
    );

    it("the CLI generates the icons", async () => {
      // The script itself: pnpm's node_modules/.bin holds shell scripts that run it
      const cli = installedCopy("@monicon/cli", project.dir);
      const { bin } = JSON.parse(
        fs.readFileSync(path.join(cli, "package.json"), "utf8"),
      );
      const monicon = path.join(
        cli,
        typeof bin === "string" ? bin : bin.monicon,
      );

      // From its folder, where its config file is
      const app = project.start({ bin: monicon, args: ["generate"] }, "cli");

      expect(describeExit(await app.waitForExit(60_000)), app.output).toBe(
        "exit code 0",
      );
      expect(app.output).not.toMatch(MONICON_ERROR);
      expect(project.read("cli/icons/mdi/home.svg")).toContain("<svg");
    });

    it.each([
      ["Vite", "vite/build.mjs"],
      ["Rollup", "rollup/build.mjs"],
      ["webpack", "webpack/build.cjs"],
      ["esbuild", "esbuild/build.mjs"],
    ])("%s bundles the icon Monicon generates", async (_, script) => {
      const folder = path.dirname(script);
      const app = project.start(
        { bin: path.join(project.dir, script), args: [] },
        folder,
      );

      expect(describeExit(await app.waitForExit(120_000)), app.output).toBe(
        "exit code 0",
      );
      expect(app.output).not.toMatch(MONICON_ERROR);
      expect(project.read(`${folder}/icons/mdi/home.svg`)).toContain("<svg");

      const bundles = fs
        .readdirSync(path.join(project.dir, folder, "dist"))
        .map((file) => project.read(`${folder}/dist/${file}`));

      expect(bundles.join("\n")).toContain("<svg");
    });
  },
);
