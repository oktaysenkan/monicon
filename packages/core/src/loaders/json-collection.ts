import { Effect, Predicate, Record, Result, Schema } from "effect";
import type { Loader } from "./types";
import { isValidSvg, readBody, request, Skipped } from "./utils";

export type JSONCollectionLoaderOptions =
  | string
  | {
      url: string;
      options?: RequestInit;
    };

const Collection = Schema.Record(Schema.String, Schema.Unknown);

export const loadJSONCollection: Loader<JSONCollectionLoaderOptions> =
  (input) =>
  ({ fetch, logger }) => {
    const { url, options } = Predicate.isString(input)
      ? { url: input, options: undefined }
      : input;

    return Effect.runPromise(
      Effect.gen(function* () {
        const response = yield* request(fetch, url, options);
        const collection = yield* readBody(url, () => response.json()).pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(Collection)),
          Effect.mapError(
            () =>
              new Skipped({
                message: `Unable to parse response from "${url}".`,
              }),
          ),
        );

        const [svgs, invalid] = Record.partition(collection, (svg) =>
          Predicate.isString(svg) && isValidSvg(svg)
            ? Result.succeed(svg)
            : Result.fail(svg),
        );

        Record.keys(invalid).forEach(() =>
          logger.warn(`The response from "${url}" is not a valid SVG.`),
        );

        return svgs;
      }).pipe(
        Effect.catchTag("Skipped", ({ message }) =>
          Effect.sync(() => {
            logger.warn(message);
            return {};
          }),
        ),
      ),
    );
  };
