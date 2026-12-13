import { Effect } from "effect";

/**
 * `Effect.tryPromise` that, when interrupted, waits for the Promise to settle: `signal` is
 * aborted, as `Effect.tryPromise` does, and the interruption ends only once the Promise has
 * resolved or rejected. So a started plugin hook, loader or request is never left running behind a
 * generation that has already ended. Fails with what the function throws or rejects with.
 */
export const tryPromiseSettled = <A>(
  evaluate: (signal: AbortSignal) => PromiseLike<A> | A,
): Effect.Effect<A, unknown> =>
  Effect.callback<A, unknown>((resume) => {
    const controller = new AbortController();

    const promise = Promise.resolve().then(() => evaluate(controller.signal));

    promise.then(
      (value) => resume(Effect.succeed(value)),
      (error: unknown) => resume(Effect.fail(error)),
    );

    return Effect.callback<void>((settled) => {
      controller.abort();

      const done = () => settled(Effect.void);

      promise.then(done, done);
    });
  });
