import { Effect, Schedule } from "effect";

/** How requests are retried and timed out. Times are in milliseconds. */
export type NetworkPolicy = {
  /** Retries after the first attempt; 0 turns retries off */
  readonly retries: number;
  /** Timeout of each attempt */
  readonly timeout: number;
  /** Delay before the first retry; it doubles for each one after */
  readonly retryDelay: number;
};

export const DEFAULT_RETRIES = 2;
export const DEFAULT_RETRY_DELAY = 250;
/** Requests for icons by name, and the loader `fetch` */
export const DEFAULT_TIMEOUT = 15_000;
/** Downloads of full collections, which can be 100 MB */
export const DEFAULT_COLLECTION_TIMEOUT = 120_000;

/** The user's `network` option over the defaults for one kind of request. */
export const networkPolicy = (
  network: { retries?: number; timeout?: number } | undefined,
  defaultTimeout: number,
): NetworkPolicy => ({
  retries: network?.retries ?? DEFAULT_RETRIES,
  timeout: network?.timeout ?? defaultTimeout,
  retryDelay: DEFAULT_RETRY_DELAY,
});

/** 5xx and 429 may succeed on a later attempt; other statuses won't. */
export const isRetryableStatus = (status: number) =>
  status >= 500 || status === 429;

/** The error of a timed-out attempt, named like the one `AbortSignal.timeout()` produces. */
export const timeoutError = (url: string, timeout: number) => {
  const error = new Error(`Request to "${url}" timed out after ${timeout} ms.`);
  error.name = "TimeoutError";
  return error;
};

/**
 * Run each attempt with the policy's timeout, and retry with exponential backoff while
 * `isRetryable` holds for its error. A timed-out attempt is interrupted and fails with `onTimeout()`.
 */
export const withNetworkPolicy =
  <E>(
    policy: NetworkPolicy,
    options: { onTimeout: () => E; isRetryable: (error: E) => boolean },
  ) =>
  <A, R>(attempt: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    attempt.pipe(
      Effect.timeoutOrElse({
        duration: policy.timeout,
        orElse: () => Effect.fail(options.onTimeout()),
      }),
      Effect.retry({
        times: policy.retries,
        schedule: Schedule.exponential(policy.retryDelay),
        while: options.isRetryable,
      }),
    );
