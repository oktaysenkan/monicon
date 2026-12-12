import { cosmiconfig, defaultLoaders, type Loader } from "cosmiconfig";
import { loadJsSync } from "cosmiconfig/dist/loaders.js";
import { Effect, Layer, Predicate } from "effect";
import { createJiti } from "jiti";
import { pathToFileURL } from "url";
import { ConfigFile } from "../../application/ports/config-file";
import { ConfigLoadError } from "../../domain/errors/config-load-error";

const isEsmOnlyError = (error: unknown) =>
  (Predicate.hasProperty(error, "code") &&
    (error.code === "ERR_REQUIRE_ESM" ||
      error.code === "ERR_REQUIRE_ASYNC_MODULE")) ||
  (error instanceof SyntaxError &&
    /Cannot use import statement outside a module|Unexpected token 'export'/.test(
      error.message,
    ));

/**
 * Node's own `import()`, also in the CommonJS build: esbuild leaves an import of a computed
 * specifier as it is, where it would turn `import("x")` into `require("x")`
 */
const dynamicImport = (specifier: string): Promise<{ default?: unknown }> =>
  import(specifier);

/** Import an ES module config, bypassing the module cache so an edited config is read again. */
const importFresh = (filepath: string) => {
  const url = pathToFileURL(filepath);

  url.searchParams.set("t", Date.now().toString());

  return dynamicImport(url.href).then((module) => module.default);
};

/** Whether `require()` returned an ES module, as Node.js does with require(esm) */
const isEsModule = (value: unknown) =>
  (value as { [Symbol.toStringTag]?: unknown } | null)?.[Symbol.toStringTag] ===
  "Module";

/**
 * Load a JS config with `require()`, and an ES module with `import()`. Node.js keeps an ES module
 * that require(esm) loaded for the life of the process, so an edited config would stay stale.
 */
const loadJs: Loader = (filepath, content) =>
  Promise.resolve()
    .then(() => loadJsSync(filepath, content))
    .then(
      (config) => (isEsModule(config) ? importFresh(filepath) : config),
      (error: unknown) => {
        if (!isEsmOnlyError(error)) throw error;

        return importFresh(filepath);
      },
    );

/**
 * Load a TS config (`.ts`, `.cts` or `.mts`) with jiti, without caching it, so an edited config is
 * read again. cosmiconfig's own loader writes a temporary `.cjs` next to the config and leaves it
 * in the require cache, which breaks webpack's persistent cache once it is deleted.
 */
const loadTs: Loader = (filepath) =>
  createJiti(filepath, { moduleCache: false }).import(filepath, {
    default: true,
  });

/** A config file was found but its loader failed; carries the path to `ConfigLoadError`. */
class LoadFailure {
  constructor(
    readonly filepath: string,
    readonly cause: unknown,
  ) {}
}

const withFilepath =
  (loader: Loader): Loader =>
  (filepath, content) =>
    Promise.resolve()
      .then(() => loader(filepath, content))
      .catch((cause: unknown) => {
        throw new LoadFailure(filepath, cause);
      });

/** Every config file format, in cosmiconfig's order, then the CommonJS and ES TypeScript modules */
const extensions = [
  "json",
  "yaml",
  "yml",
  "js",
  "ts",
  "cjs",
  "mjs",
  "cts",
  "mts",
];

/**
 * Where to look for the config, in each directory from the working directory up: `package.json`'s
 * `monicon` key, then `.moniconrc` and `.config/moniconrc` (YAML or JSON) and each format of them,
 * then `monicon.config` in each format
 */
const searchPlaces = [
  "package.json",
  ".moniconrc",
  ...extensions.map((extension) => `.moniconrc.${extension}`),
  ".config/moniconrc",
  ...extensions.map((extension) => `.config/moniconrc.${extension}`),
  ...["js", "ts", "cjs", "mjs", "cts", "mts", "json", "yaml", "yml"].map(
    (extension) => `monicon.config.${extension}`,
  ),
];

const explorer = cosmiconfig("monicon", {
  cache: false,
  searchPlaces,
  loaders: Object.fromEntries(
    Object.entries({
      ...defaultLoaders,
      ".js": loadJs,
      ".mjs": (filepath: string) => importFresh(filepath),
      ".cjs": loadJsSync,
      ".ts": loadTs,
      ".cts": loadTs,
      ".mts": loadTs,
    }).map(([extension, loader]) => [extension, withFilepath(loader)]),
  ),
});

const toConfigFile = ({
  filepath,
  config,
}: {
  filepath: string;
  config?: unknown;
}) => ({
  filepath,
  config:
    (Predicate.hasProperty(config, "default") && config.default) || config,
});

const toConfigLoadError = (fallbackPath: string) => (error: unknown) =>
  error instanceof LoadFailure
    ? new ConfigLoadError({ filepath: error.filepath, cause: error.cause })
    : new ConfigLoadError({ filepath: fallbackPath, cause: error });

/** The config file, found and loaded with cosmiconfig. */
export const layer = Layer.succeed(
  ConfigFile,
  ConfigFile.of({
    find: Effect.tryPromise({
      try: () => explorer.search(),
      catch: toConfigLoadError(process.cwd()),
    }).pipe(Effect.map((result) => (result ? toConfigFile(result) : null))),

    load: (filepath) =>
      Effect.tryPromise({
        try: () => explorer.load(filepath),
        catch: toConfigLoadError(filepath),
      }).pipe(
        Effect.map((result) =>
          toConfigFile(result ?? { filepath, config: undefined }),
        ),
      ),
  }),
);
