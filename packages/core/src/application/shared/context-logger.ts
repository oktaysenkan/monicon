import { Effect } from "effect";
import type { MoniconLogger } from "../ports/logger";

/**
 * A `MoniconLogger` for plugins and loaders that logs through Effect's loggers, as they are where
 * this Effect runs. So their messages go where Monicon's own go.
 */
export const contextLogger: Effect.Effect<MoniconLogger> = Effect.map(
  Effect.context<never>(),
  (context) => {
    const run = Effect.runSyncWith(context);

    const log =
      (level: (...message: ReadonlyArray<unknown>) => Effect.Effect<void>) =>
      (message: string, error?: unknown) =>
        run(error === undefined ? level(message) : level(message, error));

    return {
      info: log(Effect.logInfo),
      warn: log(Effect.logWarning),
      error: log(Effect.logError),
    };
  },
);
