import { describe, expect, it, vi } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { fetchWithPolicy } from "./loader-fetch";
import { isRetryableStatus } from "./network-policy";
import { RequestFailure } from "./request-failures";

const policy = { retries: 2, timeout: 1_000, retryDelay: 1 };

/** A fetch that answers with each status in turn, an Error meaning a network error */
const fetchAnswering = (...answers: Array<number | Error>) => {
  let index = 0;

  return vi.fn(async () => {
    const answer = answers[Math.min(index++, answers.length - 1)];

    if (answer instanceof Error) throw answer;

    return new Response(String(answer), { status: answer });
  });
};

const run = (
  fetchFn: typeof fetch,
  init?: RequestInit,
  overrides: Partial<typeof policy> = {},
) =>
  fetchWithPolicy(fetchFn, "https://example.test/x", init, {
    ...policy,
    ...overrides,
  });

/** Wait, in real time, until `assertion` passes */
const eventually = (assertion: () => void) =>
  Effect.promise(() => vi.waitFor(assertion));

describe("fetchWithPolicy", () => {
  it.live.each([500, 502, 503, 429])("retries a %i", (status) =>
    Effect.gen(function* () {
      const fetchFn = fetchAnswering(status, 200);

      expect((yield* run(fetchFn)).status).toBe(200);
      expect(fetchFn).toHaveBeenCalledTimes(2);
    }),
  );

  it.live.each([400, 401, 403, 404])("doesn't retry a %i", (status) =>
    Effect.gen(function* () {
      const fetchFn = fetchAnswering(status, 200);

      expect((yield* run(fetchFn)).status).toBe(status);
      expect(fetchFn).toHaveBeenCalledTimes(1);
    }),
  );

  it.live("retries a network error", () =>
    Effect.gen(function* () {
      const fetchFn = fetchAnswering(new TypeError("fetch failed"), 200);

      expect((yield* run(fetchFn)).status).toBe(200);
    }),
  );

  it.live(
    "makes at most retries + 1 attempts when statuses and network errors mix",
    () =>
      Effect.gen(function* () {
        const fetchFn = fetchAnswering(503, new TypeError("fetch failed"));

        expect(yield* Effect.flip(run(fetchFn))).toBeInstanceOf(RequestFailure);
        expect(fetchFn).toHaveBeenCalledTimes(3);
      }),
  );

  it.live(
    "returns the last retryable response once the retries are spent",
    () =>
      Effect.gen(function* () {
        const fetchFn = fetchAnswering(503);

        expect((yield* run(fetchFn)).status).toBe(503);
        expect(fetchFn).toHaveBeenCalledTimes(3);
      }),
  );

  it.live("fails with the last network error once the retries are spent", () =>
    Effect.gen(function* () {
      const cause = new TypeError("fetch failed");

      expect(yield* Effect.flip(run(fetchAnswering(cause)))).toEqual(
        new RequestFailure({ cause }),
      );
    }),
  );

  it.live("doesn't retry with retries: 0", () =>
    Effect.gen(function* () {
      const fetchFn = fetchAnswering(502, 200);

      expect((yield* run(fetchFn, undefined, { retries: 0 })).status).toBe(502);
      expect(fetchFn).toHaveBeenCalledTimes(1);
    }),
  );

  it.live("times out an attempt and aborts its request", () =>
    Effect.gen(function* () {
      const signals: AbortSignal[] = [];
      const fetchFn = vi.fn(
        (_input: unknown, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            signals.push(init!.signal!);
            init!.signal!.addEventListener("abort", () =>
              reject(new Error("aborted")),
            );
          }),
      );

      const failure = yield* Effect.flip(
        run(fetchFn as typeof fetch, undefined, { timeout: 20 }),
      );

      expect(failure.cause).toMatchObject({ name: "TimeoutError" });
      expect(fetchFn).toHaveBeenCalledTimes(3);
      expect(signals.every((signal) => signal.aborted)).toBe(true);
    }),
  );

  it.live("doesn't retry a request aborted through the caller's signal", () =>
    Effect.gen(function* () {
      const controller = new AbortController();
      const fetchFn = vi.fn(async () => {
        controller.abort();
        throw new Error("aborted");
      });

      expect(
        yield* Effect.flip(run(fetchFn, { signal: controller.signal })),
      ).toBeInstanceOf(RequestFailure);
      expect(fetchFn).toHaveBeenCalledTimes(1);
    }),
  );

  it.live("aborts the request in flight when interrupted", () =>
    Effect.gen(function* () {
      let signal: AbortSignal | undefined;
      const fetchFn = vi.fn(
        (_input: unknown, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            signal = init!.signal!;
            signal.addEventListener("abort", () =>
              reject(new Error("aborted")),
            );
          }),
      );

      const fiber = yield* Effect.forkChild(run(fetchFn as typeof fetch));
      yield* eventually(() => expect(signal).toBeDefined());
      yield* Fiber.interrupt(fiber);

      expect(signal!.aborted).toBe(true);
      expect(fetchFn).toHaveBeenCalledTimes(1);
    }),
  );
});

describe("isRetryableStatus", () => {
  it("is true for 5xx and 429 only", () => {
    expect([500, 504, 429].every(isRetryableStatus)).toBe(true);
    expect([200, 304, 400, 404, 418].some(isRetryableStatus)).toBe(false);
  });
});
