import chokidar, { type FSWatcher } from "chokidar";
import { Effect, Layer, Queue, Stream } from "effect";
import { ConfigWatcher } from "../../application/ports/config-file";

/** Wait for the watcher to be ready, failing if it errors before. */
const ready = (watcher: FSWatcher) =>
  Effect.callback<void, unknown>((resume) => {
    watcher.once("ready", () => resume(Effect.void));
    watcher.once("error", (error: unknown) => resume(Effect.fail(error)));
  });

/** The config watcher, on chokidar. */
export const layer = Layer.succeed(
  ConfigWatcher,
  ConfigWatcher.of({
    watch: (filepath) =>
      Effect.gen(function* () {
        const changes = yield* Queue.unbounded<void>();

        const watcher = yield* Effect.acquireRelease(
          Effect.sync(() => chokidar.watch(filepath).on("change", () => Queue.offerUnsafe(changes, undefined))),
          (watcher) => Effect.promise(() => watcher.close())
        );

        yield* ready(watcher).pipe(Effect.orDie);

        return Stream.fromQueue(changes);
      }),
  })
);
