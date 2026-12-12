import { Context, type Effect, type Scope, type Stream } from "effect";
import type { ConfigLoadError } from "../../domain/errors/config-load-error";

/** A loaded config file. `config` is its export, not yet validated. */
export type LoadedConfigFile = {
  readonly filepath: string;
  readonly config: unknown;
};

/** Where the config file is found and loaded. */
export class ConfigFile extends Context.Service<
  ConfigFile,
  {
    /** Search for the config file from the working directory, or `null` when there is none. */
    readonly find: Effect.Effect<LoadedConfigFile | null, ConfigLoadError>;
    /** Load the config file at `filepath` again, bypassing every cache. */
    readonly load: (
      filepath: string,
    ) => Effect.Effect<LoadedConfigFile, ConfigLoadError>;
  }
>()("@monicon/core/ConfigFile") {}

/** Watches the config file for changes. */
export class ConfigWatcher extends Context.Service<
  ConfigWatcher,
  {
    /**
     * Start watching the file at `filepath`, once the watcher is ready. The stream emits on every
     * change; the watcher closes with the scope.
     */
    readonly watch: (
      filepath: string,
    ) => Effect.Effect<Stream.Stream<void>, never, Scope.Scope>;
  }
>()("@monicon/core/ConfigWatcher") {}
