import { describe, expect, it } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { tryPromiseSettled } from "./try-promise-settled";

describe("tryPromiseSettled", () => {
  it.effect("succeeds with the resolved value", () =>
    Effect.gen(function* () {
      expect(yield* tryPromiseSettled(async () => 1)).toBe(1);
    }),
  );

  it.effect("fails with what the function throws or rejects with", () =>
    Effect.gen(function* () {
      const thrown = new Error("thrown");
      const rejected = new Error("rejected");

      expect(
        yield* Effect.flip(
          tryPromiseSettled(() => {
            throw thrown;
          }),
        ),
      ).toBe(thrown);
      expect(
        yield* Effect.flip(tryPromiseSettled(() => Promise.reject(rejected))),
      ).toBe(rejected);
    }),
  );

  it.live(
    "aborts the signal on interruption and waits for the promise to settle",
    () =>
      Effect.gen(function* () {
        const events: string[] = [];

        const fiber = yield* Effect.forkChild(
          tryPromiseSettled(
            (signal) =>
              new Promise<void>((resolve) => {
                signal.addEventListener("abort", () => {
                  events.push("aborted");
                  setTimeout(() => {
                    events.push("settled");
                    resolve();
                  }, 20);
                });
              }),
          ),
        );

        yield* Effect.sleep("5 millis");
        yield* Fiber.interrupt(fiber);
        events.push("interrupted");

        expect(events).toEqual(["aborted", "settled", "interrupted"]);
      }),
  );
});
