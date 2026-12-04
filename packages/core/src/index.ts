import { Result } from "better-result";
import merge from "deepmerge";
export * from "./types";

import { MoniconPluginContext, MoniconPluginFunction } from "./plugins";
import type { MoniconConfig } from "./types";
import { loadConfigFile, watchConfigFile } from "./utils/config-loader";
import { writeFiles } from "./utils/file-system";
import { generateIcons } from "./utils/icon-processor";
import { loadPlugins, runPlugins } from "./utils/plugin-loader";

/**
 * Run generations one at a time, so concurrent runs don't write the same files
 */
let generationQueue: Promise<unknown> = Promise.resolve();

const runExclusive = <T>(task: () => Promise<T>): Promise<T> => {
  const previous = generationQueue;

  const run = (async () => {
    await previous;

    return task();
  })();

  generationQueue = Result.tryPromise(() => run);

  return run;
};

/**
 * Prepare the icon files
 * @param config - The config
 * @param configModified - Whether the config has been modified
 */
const prepareIconFiles = (
  config: Required<MoniconConfig>,
  context: MoniconPluginContext
) =>
  runExclusive(async () => {
    const icons = await generateIcons(config);

    const plugins = await loadPlugins(config, context, icons);

    const files = await runPlugins(plugins, context, icons);

    await Promise.all(
      plugins.map(async (plugin) =>
        plugin.beforeWriteFiles?.({ ...context, files })
      )
    );

    await writeFiles(files);

    await Promise.all(
      plugins.map(async (plugin) =>
        plugin.afterWriteFiles?.({ ...context, files })
      )
    );
  });

/**
 * Remove duplicate plugin instances
 */
const resolvePlugins = (plugins: MoniconPluginFunction[]) =>
  Array.from(new Set(plugins));

const defaultConfig: Required<MoniconConfig> = {
  icons: [],
  watch: false,
  plugins: [],
  loaders: {},
  collections: [],
};

const resolveConfig = (
  fileConfig: MoniconConfig | undefined,
  options: MoniconConfig | undefined
) => {
  const config = merge.all<Required<MoniconConfig>>([
    defaultConfig,
    fileConfig ?? {},
    options ?? {},
  ]);

  config.plugins = resolvePlugins(config.plugins);

  return config;
};

/**
 * Bootstrap the icon generator
 * @param options - The options, merged over the config file
 */
export const bootstrap = async (options?: MoniconConfig) => {
  const loadedConfig = await loadConfigFile();

  const config = resolveConfig(loadedConfig?.config, options);

  console.log("[Monicon] Starting icon generation...");

  if (config.watch) console.log("[Monicon] Watching for config changes...");

  await prepareIconFiles(config, {
    configFilePath: loadedConfig.filepath,
    configUpdated: false,
  });

  if (config.watch && loadedConfig.filepath) {
    await watchConfigFile({
      filepath: loadedConfig.filepath,
      onUpdate: async (newConfig) => {
        console.log("[Monicon] Config updated, re-generating icons...");

        await prepareIconFiles(resolveConfig(newConfig, options), {
          configFilePath: loadedConfig.filepath,
          configUpdated: true,
        });
      },
    });
  }
};
