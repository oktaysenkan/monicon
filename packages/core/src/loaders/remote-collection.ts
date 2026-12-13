import { Array as Arr, Effect, Predicate, Record, Result } from "effect";
import type { Loader } from "./types";
import { isValidSvg, readBody, request, Skipped } from "./utils";

export type RemoteCollectionLoaderOptions = Record<
  string,
  | string
  | {
      url: string;
      options?: RequestInit;
    }
>;

/** The SVG at `url`; fails with the warning to log when it can't be loaded. */
const loadSvg = Effect.fnUntraced(function* (
  fetch: typeof globalThis.fetch,
  url: string,
  options: RequestInit | undefined,
) {
  const response = yield* request(fetch, url, options);
  const svg = yield* readBody(url, () => response.text());

  if (!isValidSvg(svg))
    return yield* new Skipped({
      message: `The response from "${url}" is not a valid SVG.`,
    });

  return svg;
});

export const loadRemoteCollection: Loader<RemoteCollectionLoaderOptions> =
  (input) =>
  ({ fetch, logger }) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const results = yield* Effect.forEach(
          Record.toEntries(input),
          ([name, source]) => {
            const { url, options } = Predicate.isString(source)
              ? { url: source, options: undefined }
              : source;

            return loadSvg(fetch, url, options).pipe(
              Effect.map((svg) => [name, svg] as const),
              Effect.result,
            );
          },
          { concurrency: "unbounded" },
        );

        const [loaded, skipped] = Arr.partition(results, (result) => result);

        // Warned in the order of `input`, whichever request ends first
        skipped.forEach(({ message }) => logger.warn(message));

        return Record.fromEntries(loaded);
      }),
    );
