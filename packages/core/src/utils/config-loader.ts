import { Result } from "better-result";
import chokidar from "chokidar";
import { cosmiconfig, type Loader } from "cosmiconfig";
import { loadJsSync } from "cosmiconfig/dist/loaders.js";
import { createJiti } from "jiti";
import { pathToFileURL } from "url";

import type { MoniconConfig } from "../types";

type WatchConfigFileParams = {
  /** The config file to watch. Searched for when omitted. */
  filepath?: string;
  onUpdate: (config: MoniconConfig) => void | Promise<void>;
};

const isEsmOnlyError = (error: unknown) => {
  const code = (error as { code?: string })?.code;
  const message = String((error as Error)?.message ?? "");

  return (
    code === "ERR_REQUIRE_ESM" ||
    code === "ERR_REQUIRE_ASYNC_MODULE" ||
    (error instanceof SyntaxError &&
      /Cannot use import statement outside a module|Unexpected token 'export'/.test(
        message
      ))
  );
};

const dynamicImport = new Function("specifier", "return import(specifier)") as (
  specifier: string
) => Promise<{ default?: unknown }>;

/**
 * Load a JS config with `require()`, falling back to `import()` for ES modules
 */
const loadJs: Loader = async (filepath, content) => {
  const required = Result.try(() => loadJsSync(filepath, content));

  if (required.isOk()) return required.value;

  if (!isEsmOnlyError(required.error.cause)) throw required.error.cause;

  const url = pathToFileURL(filepath);

  url.searchParams.set("t", Date.now().toString());

  return (await dynamicImport(url.href)).default;
};

/**
 * Load a TS config with jiti. cosmiconfig writes a temporary `.cjs` next to the config and
 * leaves it in the require cache, which breaks webpack's persistent cache once it is deleted
 */
const loadTs: Loader = (filepath) =>
  createJiti(filepath, { moduleCache: false }).import(filepath, { default: true });

const explorer = cosmiconfig("monicon", {
  cache: false,
  loaders: {
    ".js": loadJs,
    ".mjs": loadJs,
    ".cjs": loadJsSync,
    ".ts": loadTs,
  },
});

const getConfig = (result: { config?: any } | null) =>
  (result?.config?.default || result?.config) as MoniconConfig;

export const loadConfigFile = async () => {
  const result = await explorer.search();

  const config = getConfig(result);

  return {
    ...result,
    config,
  };
};

/**
 * Watch the config file and call `onUpdate` with the new config on every change.
 * Errors are logged, and the previously generated icons are kept.
 */
export const watchConfigFile = async ({
  filepath: filepathParam,
  onUpdate,
}: WatchConfigFileParams) => {
  const result = filepathParam ? null : await explorer.search();

  const filepath = filepathParam ?? result?.filepath;

  if (filepath) {
    const watcher = chokidar.watch(filepath);

    watcher.on("change", async (file) => {
      const update = await Result.tryPromise(async () => {
        const newResult = await explorer.load(file);

        await onUpdate(getConfig(newResult));
      });

      if (update.isErr()) {
        console.error(
          "[Monicon] Failed to apply the config change, keeping the previously generated icons.",
          update.error.cause
        );
      }
    });

    await new Promise<void>((resolve) => watcher.once("ready", resolve));
  }

  return result;
};
