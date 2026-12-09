import { Effect } from "effect";

/**
 * Run a Promise-returning function as an Effect that fails with what it throws or rejects with.
 *
 * When the Effect is interrupted, `signal` is aborted and the interruption waits for the Promise to
 * settle: a started plugin hook, loader or request is never left running behind a generation that
 * has already ended.
 */
export const awaitPromise = <A>(
  evaluate: (signal: AbortSignal) => PromiseLike<A> | A
): Effect.Effect<A, unknown> =>
  Effect.callback<A, unknown>((resume) => {
    const controller = new AbortController();

    const promise = Promise.resolve().then(() => evaluate(controller.signal));

    promise.then(
      (value) => resume(Effect.succeed(value)),
      (error: unknown) => resume(Effect.fail(error))
    );

    return Effect.callback<void>((settled) => {
      controller.abort();

      const done = () => settled(Effect.void);

      promise.then(done, done);
    });
  });
