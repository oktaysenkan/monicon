import { Effect, Fiber } from "effect";
import { describe, expect, it, vi } from "vitest";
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

const run = (fetchFn: typeof fetch, init?: RequestInit, overrides: Partial<typeof policy> = {}) =>
  Effect.runPromise(
    fetchWithPolicy(fetchFn, "https://example.test/x", init, { ...policy, ...overrides })
  );

describe("fetchWithPolicy", () => {
  it.each([500, 502, 503, 429])("retries a %i", async (status) => {
    const fetchFn = fetchAnswering(status, 200);

    expect((await run(fetchFn)).status).toBe(200);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it.each([400, 401, 403, 404])("doesn't retry a %i", async (status) => {
    const fetchFn = fetchAnswering(status, 200);

    expect((await run(fetchFn)).status).toBe(status);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("retries a network error", async () => {
    const fetchFn = fetchAnswering(new TypeError("fetch failed"), 200);

    expect((await run(fetchFn)).status).toBe(200);
  });

  it("makes at most retries + 1 attempts when statuses and network errors mix", async () => {
    const fetchFn = fetchAnswering(503, new TypeError("fetch failed"));

    await expect(run(fetchFn)).rejects.toBeInstanceOf(RequestFailure);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it("returns the last retryable response once the retries are spent", async () => {
    const fetchFn = fetchAnswering(503);

    expect((await run(fetchFn)).status).toBe(503);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it("fails with the last network error once the retries are spent", async () => {
    const cause = new TypeError("fetch failed");

    await expect(run(fetchAnswering(cause))).rejects.toEqual(new RequestFailure({ cause }));
  });

  it("doesn't retry with retries: 0", async () => {
    const fetchFn = fetchAnswering(502, 200);

    expect((await run(fetchFn, undefined, { retries: 0 })).status).toBe(502);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("times out an attempt and aborts its request", async () => {
    const signals: AbortSignal[] = [];
    const fetchFn = vi.fn(
      (_input: unknown, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          signals.push(init!.signal!);
          init!.signal!.addEventListener("abort", () => reject(new Error("aborted")));
        })
    );

    const failure = await run(fetchFn as typeof fetch, undefined, { timeout: 20 }).catch((error) => error);

    expect(failure.cause).toMatchObject({ name: "TimeoutError" });
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(signals.every((signal) => signal.aborted)).toBe(true);
  });

  it("doesn't retry a request aborted through the caller's signal", async () => {
    const controller = new AbortController();
    const fetchFn = vi.fn(async () => {
      controller.abort();
      throw new Error("aborted");
    });

    await expect(run(fetchFn, { signal: controller.signal })).rejects.toBeInstanceOf(RequestFailure);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("aborts the request in flight when interrupted", async () => {
    let signal: AbortSignal | undefined;
    const fetchFn = vi.fn(
      (_input: unknown, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          signal = init!.signal!;
          signal.addEventListener("abort", () => reject(new Error("aborted")));
        })
    );

    const fiber = Effect.runFork(fetchWithPolicy(fetchFn as typeof fetch, "https://example.test/x", undefined, policy));
    await vi.waitFor(() => expect(signal).toBeDefined());
    await Effect.runPromise(Fiber.interrupt(fiber));

    expect(signal!.aborted).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe("isRetryableStatus", () => {
  it("is true for 5xx and 429 only", () => {
    expect([500, 504, 429].every(isRetryableStatus)).toBe(true);
    expect([200, 304, 400, 404, 418].some(isRetryableStatus)).toBe(false);
  });
});
