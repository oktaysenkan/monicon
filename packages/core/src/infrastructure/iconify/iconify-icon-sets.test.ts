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

/** Search Iconify through `fetchFn`, with one retry */
const searchIcons = (
  fetchFn: (url: string) => Promise<Response>,
  options: { prefix?: string; limit: number },
) =>
  IconSets.use((iconSets) => iconSets.searchIcons("home", options)).pipe(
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

const searchResult = (count: number) =>
  new Response(
    JSON.stringify({
      icons: Array.from({ length: count }, (_, index) => `mdi:home-${index}`),
    }),
  );

describe("Iconify search", () => {
  it.live(
    "asks for at least 32 icons, Iconify's minimum, and returns at most the limit",
    () =>
      Effect.gen(function* () {
        const fetchFn = vi.fn(async (_url: string) => searchResult(40));

        expect(yield* searchIcons(fetchFn, { limit: 5 })).toEqual([
          "mdi:home-0",
          "mdi:home-1",
          "mdi:home-2",
          "mdi:home-3",
          "mdi:home-4",
        ]);

        const url = new URL(fetchFn.mock.calls[0][0]);

        expect(url.origin + url.pathname).toBe(
          "https://api.iconify.design/search",
        );
        expect(url.searchParams.get("query")).toBe("home");
        expect(url.searchParams.get("limit")).toBe("32");
        expect(url.searchParams.has("prefix")).toBe(false);
      }),
  );

  it.live("asks for more than 32 icons, and only in the prefix", () =>
    Effect.gen(function* () {
      const fetchFn = vi.fn(async (_url: string) => searchResult(100));

      expect(
        yield* searchIcons(fetchFn, { prefix: "mdi", limit: 100 }),
      ).toHaveLength(100);

      const url = new URL(fetchFn.mock.calls[0][0]);

      expect(url.searchParams.get("limit")).toBe("100");
      expect(url.searchParams.get("prefix")).toBe("mdi");
    }),
  );

  it.live("retries a failed search", () =>
    Effect.gen(function* () {
      const fetchFn = vi
        .fn()
        .mockImplementationOnce(async () => new Response("", { status: 503 }))
        .mockImplementation(async () => searchResult(1));

      expect(yield* searchIcons(fetchFn, { limit: 32 })).toEqual([
        "mdi:home-0",
      ]);
      expect(fetchFn).toHaveBeenCalledTimes(2);
    }),
  );

  it.live(
    "fails with IconSetFetchError for an answer without icons, without retrying",
    () =>
      Effect.gen(function* () {
        const fetchFn = vi.fn(async () => new Response('{"total":0}'));

        expect(
          yield* Effect.flip(searchIcons(fetchFn, { limit: 32 })),
        ).toMatchObject({ name: "IconSetFetchError", status: 200 });
        expect(fetchFn).toHaveBeenCalledTimes(1);
      }),
  );
});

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
