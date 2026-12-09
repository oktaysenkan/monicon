import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { describe, expect, it, vi } from "vitest";
import { IconSets } from "../../application/ports/icon-sets";
import { NetworkOptions } from "../../application/ports/network-options";
import * as IconifyIconSets from "./iconify-icon-sets";

const mdi = JSON.stringify({ prefix: "mdi", icons: { home: { body: "<path/>" } } });

/** A body that fails while it is read, as when the connection drops */
const brokenBody = () =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.error(new TypeError("terminated"));
      },
    })
  );

/** Fetch the "mdi" collection through `fetchFn`, retrying without delay */
const fetchCollection = (fetchFn: (url: string) => Promise<Response>) =>
  Effect.runPromise(
    IconSets.use((iconSets) => iconSets.fetchCollection("mdi")).pipe(
      Effect.provide(
        IconifyIconSets.layer.pipe(
          Layer.provide(FetchHttpClient.layer),
          Layer.provide(Layer.succeed(FetchHttpClient.Fetch, ((input: URL) => fetchFn(input.href)) as typeof fetch))
        )
      ),
      Effect.provideService(NetworkOptions, { retries: 1 })
    )
  );

describe("Iconify icon sets", () => {
  it("retries a body that fails to arrive", async () => {
    const fetchFn = vi.fn().mockImplementationOnce(async () => brokenBody()).mockImplementation(async () => new Response(mdi));

    expect(await fetchCollection(fetchFn)).toMatchObject({ prefix: "mdi" });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("returns null for a 404", async () => {
    expect(await fetchCollection(async () => new Response("", { status: 404 }))).toBeNull();
  });

  it("fails with IconSetFetchError for a body that isn't JSON, without retrying", async () => {
    const fetchFn = vi.fn(async () => new Response("{"));

    await expect(fetchCollection(fetchFn)).rejects.toMatchObject({ name: "IconSetFetchError", status: 200 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("fails with the status of the last attempt once retries are spent", async () => {
    const fetchFn = vi.fn(async () => new Response("", { status: 503 }));

    await expect(fetchCollection(fetchFn)).rejects.toMatchObject({ name: "IconSetFetchError", status: 503 });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});
