import { Effect, Exit, ManagedRuntime, Scope } from "effect";
import type { MoniconConfig } from "../types";
import { Monicon, MoniconLive } from "./monicon";

/** What `bootstrap()` resolves to. */
export type MoniconHandle = {
  /**
   * Close the config watcher and cancel a running generation that hasn't started writing files.
   * Resolves when everything has settled. Safe to call twice, and when watch mode is off.
   */
  stop(): Promise<void>;
};

/**
 * One Monicon for the process, built on first use, so separate `bootstrap()` calls share it and
 * their generations run one at a time.
 */
const runtime = ManagedRuntime.make(MoniconLive);

/**
 * Start Monicon in a scope of its own, which stays open while it watches. On failure the scope is
 * closed at once.
 */
const start = (options: MoniconConfig | undefined) =>
  Effect.gen(function* () {
    const scope = yield* Scope.make();

    yield* Monicon.use((monicon) => monicon.start(options)).pipe(
      Scope.provide(scope),
      Effect.onError(() => Scope.close(scope, Exit.void))
    );

    return scope;
  });

/**
 * Bootstrap the icon generator: generate the icons once and, in watch mode, again on every change
 * of the config file.
 * @param options - The options, merged over the config file
 * @returns Once the first generation is done, a handle to stop watching
 */
export const bootstrap = async (options?: MoniconConfig): Promise<MoniconHandle> => {
  const scope = await runtime.runPromise(start(options));

  let stopped: Promise<void> | undefined;

  return {
    stop: () => (stopped ??= runtime.runPromise(Scope.close(scope, Exit.void))),
  };
};
