import { Effect, FileSystem, Path } from "effect";
import { FileWriteError } from "../../domain/errors/file-write-error";
import {
  PluginError,
  type PluginHookName,
} from "../../domain/errors/plugin-error";
import type { Icon } from "../../domain/icon";
import type {
  MoniconPluginFile,
  MoniconPluginFunction,
  MoniconPluginInstance,
} from "../ports/plugin";
import { tryPromiseSettled } from "../shared/try-promise-settled";
import { contextLogger } from "../shared/context-logger";

export type RunPluginsInput = {
  readonly plugins: ReadonlyArray<MoniconPluginFunction>;
  readonly icons: Icon[];
  readonly configFilePath: string;
  readonly configUpdated: boolean;
};

export type RunPluginsError = PluginError | FileWriteError;

const all = { concurrency: "unbounded" } as const;

/**
 * Call one hook of a plugin, as a method so that `this` is the plugin. A missing optional hook
 * does nothing; a throw or rejection, or a missing `generate`, becomes `PluginError`.
 */
const callHook = <A>(
  plugin: MoniconPluginInstance,
  hook: PluginHookName,
  context: unknown,
) =>
  Effect.suspend(() => {
    const method = plugin[hook] as ((context: unknown) => A) | undefined;

    if (method) return tryPromiseSettled(() => method.call(plugin, context));

    return hook === "generate"
      ? Effect.fail(new TypeError("The plugin has no generate hook."))
      : Effect.succeed(undefined);
  }).pipe(
    Effect.mapError(
      (cause) => new PluginError({ plugin: plugin.name, hook, cause }),
    ),
  );

/** Write a generated file, creating its directory. */
const writeFile = Effect.fn("writeFile")(function* (
  file: MoniconPluginFile,
): Effect.fn.Return<void, FileWriteError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fs.makeDirectory(path.dirname(file.path), { recursive: true }).pipe(
    // Node's defaults, spelled out: the Node file system passes `undefined` for missing options,
    // which stricter `fs` implementations (memfs in the tests) reject
    Effect.andThen(
      fs.writeFileString(file.path, file.content, { flag: "w", mode: 0o666 }),
    ),
    Effect.mapError((cause) => new FileWriteError({ path: file.path, cause })),
  );
});

/**
 * Run the plugins over the collected icons and write the files they generate:
 * 1. `onPluginsLoad` of every plugin;
 * 2. `beforeGenerate`, `generate` and `afterGenerate` per plugin, the plugins in parallel;
 * 3. `beforeWriteFiles`, writing the files and `afterWriteFiles`.
 *
 * Interruption stops the run before step 3, after awaiting the hooks that have started. Step 3 is
 * uninterruptible, so the output folder is never left half written.
 */
export const runPlugins = Effect.fn("runPlugins")(function* (
  input: RunPluginsInput,
): Effect.fn.Return<
  MoniconPluginFile[],
  RunPluginsError,
  FileSystem.FileSystem | Path.Path
> {
  const base = {
    configFilePath: input.configFilePath,
    configUpdated: input.configUpdated,
    logger: yield* contextLogger,
  };

  const plugins = input.plugins.map((plugin) => plugin({ icons: input.icons }));

  const pluginNames = plugins.map((plugin) => plugin.name);

  yield* Effect.forEach(
    plugins,
    (plugin) =>
      callHook(plugin, "onPluginsLoad", { ...base, plugins: pluginNames }),
    all,
  );

  const generated = yield* Effect.forEach(
    plugins,
    (plugin) =>
      Effect.gen(function* () {
        const context = { ...base, icons: input.icons };

        yield* callHook(plugin, "beforeGenerate", context);

        const files = yield* callHook<MoniconPluginFile[]>(
          plugin,
          "generate",
          context,
        );

        yield* callHook(plugin, "afterGenerate", context);

        return files ?? [];
      }),
    all,
  );

  const files = generated.flat();

  yield* Effect.uninterruptible(
    Effect.gen(function* () {
      const context = { ...base, files };

      yield* Effect.forEach(
        plugins,
        (plugin) => callHook(plugin, "beforeWriteFiles", context),
        all,
      );

      yield* Effect.forEach(files, writeFile, all);

      yield* Effect.forEach(
        plugins,
        (plugin) => callHook(plugin, "afterWriteFiles", context),
        all,
      );
    }),
  );

  return files;
});
