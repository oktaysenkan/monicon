import { Cause, Effect, Exit, Fiber, type Scope, Stream } from "effect";

export const FIRST_GENERATION_FAILED = "Failed to generate the icons.";

export const CONFIG_CHANGE_FAILED =
  "Failed to apply the config change, keeping the previously generated icons.";

/** When to try a generation that failed on its own again: after `first` ms, doubling up to `max` */
export type RetryDelays = { readonly first: number; readonly max: number };

export const DEFAULT_RETRY_DELAYS: RetryDelays = { first: 5_000, max: 60_000 };

const describeDelay = (ms: number) => (ms < 1_000 ? `${ms}ms` : `${Math.round(ms / 1_000)}s`);

/** What a failure that will be tried again logs */
export const retryingIn = (message: string, delay: number) =>
  `${message} Retrying in ${describeDelay(delay)}.`;

/**
 * Generate the icons with the initial config, then regenerate on every change of the config file,
 * as `changes` reports them, until the scope closes:
 * 1. Reload the config. If that fails, log it and keep the previous output.
 * 2. Interrupt the generation this watch started before, if it is still running or waiting to be
 *    tried again.
 * 3. Start the new generation.
 *
 * A failed generation is logged, never raised, and the previous output kept: a config change tries
 * again, and a failure that may pass on its own (`isTransient`, such as a request that failed) is
 * also tried again after a delay. Only the first generation fails the effect, and only when nothing
 * would try it again: there is no config file to watch and the failure won't pass on its own.
 *
 * Resolves once the first generation has run. Changes are handled one at a time, in order. Closing
 * the scope interrupts the running generation, which ends before writing or, from
 * `beforeWriteFiles` on, completes.
 */
export const watchConfig = <C, E1, R1, E2, R2>(
  changes: Stream.Stream<void> | null,
  deps: {
    readonly initial: C;
    /** Load and resolve the changed config */
    readonly reload: Effect.Effect<C, E1, R1>;
    readonly generate: (config: C) => Effect.Effect<unknown, E2, R2>;
    /** Whether a failure of `generate` may pass on its own, so trying again later can succeed */
    readonly isTransient: (error: unknown) => boolean;
    readonly retryDelays?: RetryDelays;
  }
): Effect.Effect<void, E2, Scope.Scope | R1 | R2> =>
  Effect.gen(function* () {
    const delays = deps.retryDelays ?? DEFAULT_RETRY_DELAYS;
    let running: Fiber.Fiber<void> | undefined;

    // A logger that throws can't report anything; it must not end the watch either
    const logFailure = (message: string, error: unknown) =>
      Effect.logError(message, error).pipe(Effect.ignoreCause);

    /**
     * Log a failed generation and, if it may pass on its own, wait and generate again: a failure
     * that keeps happening waits twice as long each time, up to the maximum
     */
    const handleFailure = (
      cause: Cause.Cause<unknown>,
      config: C,
      message: string,
      delay: number
    ): Effect.Effect<void, never, R2> => {
      if (Cause.hasInterruptsOnly(cause)) return Effect.void;

      const error = Cause.squash(cause);

      if (!deps.isTransient(error)) return logFailure(message, error);

      return logFailure(retryingIn(message, delay), error).pipe(
        Effect.andThen(retryAfter(config, message, delay))
      );
    };

    const retryAfter = (config: C, message: string, delay: number): Effect.Effect<void, never, R2> =>
      Effect.sleep(delay).pipe(
        Effect.andThen(generateUntilDone(config, message, Math.min(delay * 2, delays.max)))
      );

    const generateUntilDone = (config: C, message: string, delay = delays.first): Effect.Effect<void, never, R2> =>
      deps.generate(config).pipe(
        Effect.asVoid,
        Effect.catchCause((cause) => handleFailure(cause, config, message, delay))
      );

    const first = yield* Effect.exit(deps.generate(deps.initial));

    if (Exit.isFailure(first)) {
      const cannotRecover =
        Cause.hasInterruptsOnly(first.cause) || (!changes && !deps.isTransient(Cause.squash(first.cause)));

      if (cannotRecover) return yield* Effect.failCause(first.cause);

      const error = Cause.squash(first.cause);

      // Logged before resolving, so the failure shows up before whatever the caller does next
      if (deps.isTransient(error)) {
        yield* logFailure(retryingIn(FIRST_GENERATION_FAILED, delays.first), error);
        running = yield* Effect.forkScoped(retryAfter(deps.initial, FIRST_GENERATION_FAILED, delays.first));
      } else {
        yield* logFailure(FIRST_GENERATION_FAILED, error);
      }
    }

    if (!changes) return;

    const handleChange = Effect.gen(function* () {
      yield* Effect.logInfo("Config updated, re-generating icons...");

      yield* deps.reload.pipe(
        Effect.matchEffect({
          onFailure: (error) => logFailure(CONFIG_CHANGE_FAILED, error),
          onSuccess: (config) =>
            Effect.gen(function* () {
              if (running) yield* Fiber.interrupt(running);

              running = yield* Effect.forkScoped(generateUntilDone(config, CONFIG_CHANGE_FAILED));
            }),
        })
      );
    });

    // A defect while handling one change (a throwing logger, a bug) must not end the watch
    const handleChangeSafely = handleChange.pipe(
      Effect.catchCause((cause) =>
        Cause.hasInterruptsOnly(cause)
          ? Effect.failCause(cause)
          : logFailure(CONFIG_CHANGE_FAILED, Cause.squash(cause))
      )
    );

    yield* Effect.forkScoped(Stream.runForEach(changes, () => handleChangeSafely));
  });
