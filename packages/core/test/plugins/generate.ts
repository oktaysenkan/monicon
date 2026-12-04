import path from "node:path";
import type { Icon, MoniconConfig } from "../../src";
import type { MoniconPluginFunction } from "../../src/plugins";
import { generateIcons } from "../../src/utils";

/** Generate icons the way bootstrap() does */
export const iconsFor = (config: MoniconConfig) =>
  generateIcons({
    icons: [],
    watch: false,
    plugins: [],
    loaders: {},
    collections: [],
    ...config,
  });

/**
 * Run a plugin's `generate` hook
 * @returns The generated files' contents, by path relative to the working directory
 */
export const generateFiles = async (plugin: MoniconPluginFunction, icons: Icon[]) => {
  const files = await plugin({ icons }).generate({
    icons,
    configUpdated: false,
    configFilePath: "",
  });

  return Object.fromEntries(
    files.map((file) => [path.relative(process.cwd(), file.path), file.content])
  );
};
