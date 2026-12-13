import { Context, type Effect } from "effect";

/** The `fetch` that loaders get in their context. */
export class LoaderFetch extends Context.Service<
  LoaderFetch,
  {
    /**
     * Make the `fetch` for the loaders of a generation, with the network options in effect. Each
     * request is aborted when `signal` is.
     */
    readonly make: Effect.Effect<(signal: AbortSignal) => typeof fetch>;
  }
>()("@monicon/core/LoaderFetch") {}
