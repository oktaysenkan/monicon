import type { MoniconLogger } from "./logger";

/** The SVGs a loader returns, by icon name (without the prefix). */
export type LoaderResult = Record<string, string>;

/** What Monicon passes to a loader. Loaders written for 2.x can ignore it. */
export type LoaderContext = {
  /**
   * The global `fetch`, with Monicon's retries and timeout. It is aborted when watch mode cancels
   * the generation.
   */
  fetch: typeof fetch;
  logger: MoniconLogger;
};

/** A loader function as `loaders` in the config holds it. */
export type LoaderFunction = (
  context: LoaderContext,
) => Promise<LoaderResult> | LoaderResult;

export type Loader<T = any> = (input: T) => LoaderFunction;

export type Content = {
  name: string;
  content: string;
};
