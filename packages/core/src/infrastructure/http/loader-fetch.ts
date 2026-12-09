import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { LoaderFetch } from "../../application/ports/loader-fetch";
import { NetworkOptions } from "../../application/ports/network-options";
import {
  DEFAULT_TIMEOUT,
  isRetryableStatus,
  type NetworkPolicy,
  networkPolicy,
  timeoutError,
  withNetworkPolicy,
} from "./network-policy";
import { RequestFailure, RetryableStatus } from "./request-failures";

/** A signal aborted when any of `signals` is. `AbortSignal.any()` needs Node.js 20.3. */
export const anySignal = (...signals: Array<AbortSignal | null | undefined>) => {
  const controller = new AbortController();

  for (const signal of signals) {
    if (!signal) continue;

    if (signal.aborted) {
      controller.abort(signal.reason);
      break;
    }

    signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
  }

  return controller.signal;
};

const requestUrl = (input: Parameters<typeof fetch>[0]) =>
  typeof input === "string" ? input : input instanceof URL ? input.href : input.url;

/** Release the connection of a response whose body won't be read. */
const discardBody = (response: Response) =>
  Effect.tryPromise(() => response.body?.cancel() ?? Promise.resolve()).pipe(Effect.ignore);

/**
 * One request with the network policy. A retryable status is retried while retries are left, then
 * returned like any other response. The timeout of the attempt that answers keeps applying to the
 * body the loader reads, through the request's signal. A request aborted through `init.signal` is
 * not retried.
 */
export const fetchWithPolicy = (
  fetchFn: typeof fetch,
  input: Parameters<typeof fetch>[0],
  init: RequestInit | undefined,
  policy: NetworkPolicy
): Effect.Effect<Response, RequestFailure> =>
  Effect.suspend(() => {
    const url = requestUrl(input);

    let attempts = 0;

    const attempt = Effect.suspend(() => {
      attempts++;

      const timeout = AbortSignal.timeout(policy.timeout);

      return Effect.tryPromise({
        try: (signal) => fetchFn(input, { ...init, signal: anySignal(signal, timeout, init?.signal) }),
        // An aborted request rejects with an AbortError; name the timeout instead
        catch: (cause) => new RequestFailure({ cause: timeout.aborted ? timeoutError(url, policy.timeout) : cause }),
      }).pipe(
        Effect.flatMap((response) =>
          attempts <= policy.retries && isRetryableStatus(response.status)
            ? discardBody(response).pipe(
                Effect.andThen(Effect.fail(new RetryableStatus({ response, status: response.status })))
              )
            : Effect.succeed(response)
        )
      );
    });

    return attempt.pipe(
      withNetworkPolicy<RequestFailure | RetryableStatus>(policy, {
        onTimeout: () => new RequestFailure({ cause: timeoutError(url, policy.timeout) }),
        isRetryable: () => !init?.signal?.aborted,
      }),
      Effect.catchTag("RetryableStatus", ({ response }) => Effect.succeed(response!))
    );
  });

/**
 * The loader `fetch`: Effect's `Fetch` (the global `fetch` by default) with the network policy of
 * the generation. It rejects as `fetch` would, and resolves with the last response once retries
 * are spent.
 */
export const layer = Layer.succeed(
  LoaderFetch,
  LoaderFetch.of({
    make: Effect.gen(function* () {
      const context = yield* Effect.context<never>();
      const fetchFn = yield* FetchHttpClient.Fetch;
      const policy = networkPolicy(yield* NetworkOptions, DEFAULT_TIMEOUT);

      return (signal: AbortSignal): typeof fetch =>
        (input, init) =>
          Effect.runPromiseWith(context)(
            fetchWithPolicy(fetchFn, input, { ...init, signal: anySignal(signal, init?.signal) }, policy).pipe(
              Effect.mapError((failure) => failure.cause)
            )
          );
    }),
  })
);
