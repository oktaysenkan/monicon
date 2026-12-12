import fs from "node:fs/promises";
import path from "node:path";
import { bootstrap } from "@monicon/core";
import {
  qwik,
  react,
  reactNative,
  svelte,
  svg,
  vue,
  type MoniconPluginFunction,
} from "@monicon/core/plugins";

/** The plugin that writes each format, in the order the error for an unknown format lists them */
const formats = {
  react,
  native: reactNative,
  qwik,
  vue,
  svelte,
  svg,
} satisfies Record<
  string,
  (options: { outputPath?: string }) => MoniconPluginFunction
>;

type Format = keyof typeof formats;

const isFormat = (format: string): format is Format =>
  Object.hasOwn(formats, format);

/** The dependency that picks each format, checked in this order: React Native and Qwik apps also depend on React */
const frameworks: ReadonlyArray<[dependency: string, format: Format]> = [
  ["react-native", "native"],
  ["@builder.io/qwik", "qwik"],
  ["vue", "vue"],
  ["svelte", "svelte"],
  ["react", "react"],
];

type Manifest = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

/** The format for the project in `cwd`, from the dependencies in its package.json; SVG without one */
const detectFormat = async (cwd: string): Promise<Format> => {
  const manifest = await fs
    .readFile(path.join(cwd, "package.json"), "utf8")
    .then(
      (content) => JSON.parse(content) as Manifest,
      (): Manifest => ({}),
    );

  const dependencies = {
    ...manifest.dependencies,
    ...manifest.devDependencies,
  };

  return (
    frameworks.find(([dependency]) => dependency in dependencies)?.[1] ?? "svg"
  );
};

export type AddOptions = {
  format?: string;
  output?: string;
};

/**
 * Write the icons into the project in one format, without reading or writing a config file. Sets
 * the exit code to 1 when an icon can't be added.
 */
export const add = async (icons: string[], options: AddOptions) => {
  if (icons.length === 0) {
    console.error(
      "[Monicon] Name the icons to add, for example: monicon add mdi:home",
    );
    process.exitCode = 1;
    return;
  }

  const cwd = process.cwd();
  const format = options.format ?? (await detectFormat(cwd));

  if (!isFormat(format)) {
    console.error(
      `[Monicon] Unknown format "${format}". Use one of: ${Object.keys(formats).join(", ")}.`,
    );
    process.exitCode = 1;
    return;
  }

  const requested = [...new Set(icons)];
  let found = new Set<string>();

  /** Records the icons Monicon found, and prints the files it wrote */
  const report: MoniconPluginFunction = (payload) => ({
    name: "monicon-cli-add",
    generate: () => {
      found = new Set(payload.icons.map((icon) => icon.name));

      return [];
    },
    afterWriteFiles: ({ files }) => {
      for (const file of files)
        console.log(`[Monicon] Added ${path.relative(cwd, file.path)}`);
    },
  });

  await bootstrap({
    configFile: "ignored",
    icons: requested,
    plugins: [formats[format]({ outputPath: options.output }), report],
  });

  const missing = requested.filter((icon) => !found.has(icon));

  if (missing.length > 0) {
    console.error(
      `[Monicon] Some icons could not be added: ${missing.join(", ")}`,
    );
    process.exitCode = 1;
  }
};
