import { Effect, Fiber } from "effect";
import { describe, expect, it } from "vitest";
import { awaitPromise } from "./await-promise";

describe("awaitPromise", () => {
  it("succeeds with the resolved value", async () => {
    expect(await Effect.runPromise(awaitPromise(async () => 1))).toBe(1);
  });

  it("fails with what the function throws or rejects with", async () => {
    const thrown = new Error("thrown");
    const rejected = new Error("rejected");

    expect(
      await Effect.runPromise(
        Effect.flip(
          awaitPromise(() => {
            throw thrown;
          })
        )
      )
    ).toBe(thrown);
    expect(await Effect.runPromise(Effect.flip(awaitPromise(() => Promise.reject(rejected))))).toBe(rejected);
  });

  it("aborts the signal on interruption and waits for the promise to settle", async () => {
    const events: string[] = [];

    const fiber = Effect.runFork(
      awaitPromise(
        (signal) =>
          new Promise<void>((resolve) => {
            signal.addEventListener("abort", () => {
              events.push("aborted");
              setTimeout(() => {
                events.push("settled");
                resolve();
              }, 20);
            });
          })
      )
    );

    await new Promise((resolve) => setTimeout(resolve, 5));
    await Effect.runPromise(Fiber.interrupt(fiber));
    events.push("interrupted");

    expect(events).toEqual(["aborted", "settled", "interrupted"]);
  });
});
