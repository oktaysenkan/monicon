import { describe, expect, it, vi } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { IconSets } from "../../application/ports/icon-sets";
import { NetworkOptions } from "../../application/ports/network-options";
import * as IconifyIconSets from "./iconify-icon-sets";

const mdi = JSON.stringify({
  prefix: "mdi",
  icons: { home: { body: "<path/>" } },
});

/** A body that fails while it is read, as when the connection drops */
const brokenBody = () =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.error(new TypeError("terminated"));
      },
    }),
  );

/** Fetch the "mdi" collection through `fetchFn`, with one retry */
const fetchCollection = (fetchFn: (url: string) => Promise<Response>) =>
  IconSets.use((iconSets) => iconSets.fetchCollection("mdi")).pipe(
    Effect.provide(
      IconifyIconSets.layer.pipe(
        Layer.provide(FetchHttpClient.layer),
        Layer.provide(
          Layer.succeed(FetchHttpClient.Fetch, ((input: URL) =>
            fetchFn(input.href)) as typeof fetch),
        ),
      ),
    ),
    Effect.provideService(NetworkOptions, { retries: 1 }),
  );

describe("Iconify icon sets", () => {
  it.live("retries a body that fails to arrive", () =>
    Effect.gen(function* () {
      const fetchFn = vi
        .fn()
        .mockImplementationOnce(async () => brokenBody())
        .mockImplementation(async () => new Response(mdi));

      expect(yield* fetchCollection(fetchFn)).toMatchObject({ prefix: "mdi" });
      expect(fetchFn).toHaveBeenCalledTimes(2);
    }),
  );

  it.live("returns null for a 404", () =>
    Effect.gen(function* () {
      expect(
        yield* fetchCollection(async () => new Response("", { status: 404 })),
      ).toBeNull();
    }),
  );

  it.live(
    "fails with IconSetFetchError for a body that isn't JSON, without retrying",
    () =>
      Effect.gen(function* () {
        const fetchFn = vi.fn(async () => new Response("{"));

        expect(yield* Effect.flip(fetchCollection(fetchFn))).toMatchObject({
          name: "IconSetFetchError",
          status: 200,
        });
        expect(fetchFn).toHaveBeenCalledTimes(1);
      }),
  );

  it.live(
    "fails with the status of the last attempt once retries are spent",
    () =>
      Effect.gen(function* () {
        const fetchFn = vi.fn(async () => new Response("", { status: 503 }));

        expect(yield* Effect.flip(fetchCollection(fetchFn))).toMatchObject({
          name: "IconSetFetchError",
          status: 503,
        });
        expect(fetchFn).toHaveBeenCalledTimes(2);
      }),
  );
});
