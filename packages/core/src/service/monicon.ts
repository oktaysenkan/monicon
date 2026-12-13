import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import {
  Context,
  Effect,
  FileSystem,
  Layer,
  Path,
  Predicate,
  type Scope,
  Semaphore,
} from "effect";
import { ConfigFile, ConfigWatcher } from "../application/ports/config-file";
import { IconSets } from "../application/ports/icon-sets";
import { LoaderFetch } from "../application/ports/loader-fetch";
import { NetworkOptions } from "../application/ports/network-options";
import {
  generate,
  type GenerateError,
} from "../application/use-cases/generate";
import { watchConfig } from "../application/use-cases/watch-config";
import { ConfigFileNotFoundError } from "../domain/errors/config-file-not-found-error";
import type { ConfigLoadError } from "../domain/errors/config-load-error";
import type { InvalidConfigError } from "../domain/errors/invalid-config-error";
import * as ChokidarConfigWatcher from "../infrastructure/config-file/chokidar-config-watcher";
import * as CosmiconfigConfigFile from "../infrastructure/config-file/cosmiconfig-config-file";
import * as GlobalFetch from "../infrastructure/http/global-fetch";
import * as PolicyLoaderFetch from "../infrastructure/http/loader-fetch";
import * as IconifyIconSets from "../infrastructure/iconify/iconify-icon-sets";
import * as EffectLogger from "../infrastructure/logger/effect-logger";
import type { MoniconConfig } from "../types";
import { resolveConfig, type ResolvedConfig } from "./resolve-config";

export type StartError =
  | ConfigLoadError
  | InvalidConfigError
  | ConfigFileNotFoundError
  | GenerateError;

/** The icon generator. */
export class Monicon extends Context.Service<
  Monicon,
  {
    /**
     * Resolve the config, generate the icons once and, in watch mode, again on every change of the
     * config file until the scope closes. Generations in one Monicon run one at a time, so they
     * never write the same files at once.
     *
     * In watch mode a failed generation, the first included, is logged and tried again: on the next
     * config change, and after a delay when a request failed. The first fails `start` only when
     * nothing would try it again: no config file to watch, and no failed request.
     * @param options - The options, merged over the config file
     */
    readonly start: (
      options?: MoniconConfig,
    ) => Effect.Effect<void, StartError, Scope.Scope>;
  }
>()("@monicon/core/Monicon") {}

/**
 * A failed request to Iconify, or a loader that failed, which often is a failed request too: a later
 * try can succeed without a config change
 */
const isTransient = (error: unknown) =>
  Predicate.isTagged(error, "IconSetFetchError") ||
  Predicate.isTagged(error, "LoaderError");

/** Log to the config's logger, and make requests with its network options. */
const withConfig =
  (config: ResolvedConfig) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.provideService(NetworkOptions, config.network ?? {}),
      Effect.provide(EffectLogger.layer(config.logger)),
    );

export const layer = Layer.effect(
  Monicon,
  Effect.gen(function* () {
    const configFile = yield* ConfigFile;
    const configWatcher = yield* ConfigWatcher;
    // Only these: the context the layer is built in also holds the layer's own scope
    const services = Context.pick(
      IconSets,
      LoaderFetch,
      FileSystem.FileSystem,
      Path.Path,
    )(
      yield* Effect.context<
        IconSets | LoaderFetch | FileSystem.FileSystem | Path.Path
      >(),
    );
    const generations = yield* Semaphore.make(1);

    const runGeneration = (
      config: ResolvedConfig,
      context: { configFilePath: string; configUpdated: boolean },
    ) =>
      generate({
        icons: config.icons,
        collections: config.collections,
        loaders: config.loaders,
        plugins: config.plugins,
        ...context,
      }).pipe(generations.withPermits(1), withConfig(config));

    return Monicon.of({
      start: Effect.fn("Monicon.start")(function* (options) {
        // From the options only: the config file is read after this
        const mode = options?.configFile ?? "optional";

        const file = mode === "ignored" ? null : yield* configFile.find;

        const config = yield* resolveConfig(file?.config, options);

        if (mode === "required" && !file)
          return yield* new ConfigFileNotFoundError();

        const configFilePath = file?.filepath ?? "";

        yield* Effect.gen(function* () {
          yield* Effect.logInfo("Starting icon generation...");

          if (config.watch)
            yield* Effect.logInfo("Watching for config changes...");

          const generateWith = (
            current: ResolvedConfig,
            configUpdated: boolean,
          ) => runGeneration(current, { configFilePath, configUpdated });

          if (!config.watch) return yield* generateWith(config, false);

          // Watch from before the first generation, so a change made during it is applied after it
          const changes = file
            ? yield* configWatcher.watch(file.filepath)
            : null;

          yield* watchConfig(changes, {
            initial: config,
            reload: file
              ? configFile
                  .load(file.filepath)
                  .pipe(
                    Effect.flatMap((reloaded) =>
                      resolveConfig(reloaded.config, options),
                    ),
                  )
              : Effect.succeed(config),
            generate: (current) => generateWith(current, current !== config),
            isTransient,
          });
        }).pipe(withConfig(config));
      }, Effect.provideContext(services)),
    });
  }),
);

/** Monicon on Node.js: Iconify over `fetch`, cosmiconfig, chokidar and Node's file system. */
export const MoniconLive = layer.pipe(
  Layer.provide(
    Layer.mergeAll(
      IconifyIconSets.layer,
      PolicyLoaderFetch.layer,
      CosmiconfigConfigFile.layer,
      ChokidarConfigWatcher.layer,
      NodeFileSystem.layer,
      NodePath.layer,
    ),
  ),
  Layer.provideMerge(GlobalFetch.layer),
);
