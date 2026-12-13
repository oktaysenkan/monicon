import { Layer } from "effect";
import { FetchHttpClient } from "effect/http";

/**
 * Effect's `HttpClient` on the global `fetch`, looked up for each request: Effect's own default
 * keeps the first one it sees, so a `fetch` replaced later (a polyfill, a test stub) would be
 * ignored. Also provides that `Fetch` to the loader `fetch`.
 */
export const layer = FetchHttpClient.layer.pipe(
  Layer.provideMerge(
    Layer.succeed(FetchHttpClient.Fetch, (input, init) =>
      globalThis.fetch(input, init),
    ),
  ),
);
