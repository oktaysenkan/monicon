import chokidar, { type FSWatcher } from "chokidar";
import { Effect, Layer, Queue, Stream } from "effect";
import { ConfigWatcher } from "../../application/ports/config-file";

/** Wait for the watcher to be ready, failing if it errors before. */
const ready = (watcher: FSWatcher) =>
  Effect.callback<void, unknown>((resume) => {
    watcher.once("ready", () => resume(Effect.void));
    watcher.once("error", (error: unknown) => resume(Effect.fail(error)));
  });

/**
 * A save truncates the file before it writes the new content, and chokidar drops a change event
 * that follows another within 5ms: reading on the first event can find an empty or partial
 * config, with no event left for the rest. Report a change once the file's size settles instead.
 */
const awaitWriteFinish = { stabilityThreshold: 100, pollInterval: 20 };

/** The config watcher, on chokidar. */
export const layer = Layer.succeed(
  ConfigWatcher,
  ConfigWatcher.of({
    watch: Effect.fnUntraced(function* (filepath) {
      const changes = yield* Queue.unbounded<void>();

      const watcher = yield* Effect.acquireRelease(
        Effect.sync(() =>
          chokidar
            .watch(filepath, { awaitWriteFinish })
            .on("change", () => Queue.offerUnsafe(changes, undefined)),
        ),
        (watcher) => Effect.promise(() => watcher.close()),
      );

      yield* ready(watcher).pipe(Effect.orDie);

      return Stream.fromQueue(changes);
    }),
  }),
);
