import type { IconifyJSON } from "@iconify/types";
import { Effect, Layer, Schema } from "effect";
import { HttpClient } from "effect/http";
import { IconSets } from "../../application/ports/icon-sets";
import { NetworkOptions } from "../../application/ports/network-options";
import { IconSetFetchError } from "../../domain/errors/icon-set-fetch-error";
import { chunkStrings, mergeIconSets } from "../../domain/iconify/icon-set";
import {
  DEFAULT_COLLECTION_TIMEOUT,
  DEFAULT_TIMEOUT,
  isRetryableStatus,
  networkPolicy,
  timeoutError,
  withNetworkPolicy,
} from "../http/network-policy";
import {
  causeOf,
  RequestFailure,
  RetryableStatus,
} from "../http/request-failures";

const ICONIFY_API_URL = "https://api.iconify.design";

const ICON_SETS_URL =
  "https://raw.githubusercontent.com/iconify/icon-sets/refs/heads/master/json";

type AttemptError = RequestFailure | RetryableStatus | IconSetFetchError;

type Body = { readonly status: number; readonly text: string };

/** A body in JSON */
const Json = Schema.fromJsonString(Schema.Unknown);

/**
 * What tells an icon set from the other answers of the API: a prefix and an object of icons. The
 * domain reads the icons themselves.
 */
const IconSet = Schema.Struct({
  prefix: Schema.String,
  icons: Schema.Record(Schema.String, Schema.Unknown),
});

const isIconSet = Schema.is(IconSet) as (
  value: unknown,
) => value is IconifyJSON;

/**
 * The Iconify adapter, on Effect's `HttpClient`: icons by name from the Iconify API, in requests
 * of at most 400 characters of names, and full collections from the icon-sets repository.
 *
 * Each attempt reads the whole body within its timeout, and runs in its own scope, so a timeout or
 * an interruption aborts the request and its body. The network options are read for each request.
 */
export const layer = Layer.effect(
  IconSets,
  Effect.gen(function* () {
    const client = HttpClient.withScope(yield* HttpClient.HttpClient);

    /** One attempt: `null` for a 404, the body for a 2xx */
    const attempt = (url: string) =>
      Effect.scoped(
        client.get(url).pipe(
          Effect.mapError(
            (error) => new RequestFailure({ cause: causeOf(error) }),
          ),
          Effect.flatMap(
            (response): Effect.Effect<Body | null, AttemptError> => {
              if (response.status === 404) return Effect.succeed(null);

              if (isRetryableStatus(response.status)) {
                return Effect.fail(
                  new RetryableStatus({ status: response.status }),
                );
              }

              if (response.status < 200 || response.status >= 300) {
                return Effect.fail(
                  new IconSetFetchError({ url, status: response.status }),
                );
              }

              return response.text.pipe(
                Effect.mapError(
                  (error) => new RequestFailure({ cause: causeOf(error) }),
                ),
                Effect.map((text) => ({ status: response.status, text })),
              );
            },
          ),
        ),
      );

    /**
     * Fetch an icon set
     * @returns The icon set, or `null` for a 404 or a body that isn't an icon set (the API answers
     * an unknown prefix with `404` and status 200)
     */
    const fetchIconSetJson = Effect.fnUntraced(function* (
      url: string,
      defaultTimeout: number,
    ) {
      const policy = networkPolicy(yield* NetworkOptions, defaultTimeout);

      const result = yield* attempt(url).pipe(
        withNetworkPolicy<AttemptError>(policy, {
          onTimeout: () =>
            new RequestFailure({ cause: timeoutError(url, policy.timeout) }),
          isRetryable: (error) => error._tag !== "IconSetFetchError",
        }),
        Effect.catchTags({
          RequestFailure: ({ cause }) =>
            Effect.fail(new IconSetFetchError({ url, status: null, cause })),
          RetryableStatus: ({ status }) =>
            Effect.fail(new IconSetFetchError({ url, status })),
        }),
      );

      if (!result) return null;

      const json = yield* Schema.decodeEffect(Json)(result.text).pipe(
        Effect.mapError(
          (cause) =>
            new IconSetFetchError({ url, status: result.status, cause }),
        ),
      );

      return isIconSet(json) ? json : null;
    });

    return IconSets.of({
      fetchIconSet: (prefix, names) =>
        Effect.forEach(
          chunkStrings(names),
          (chunk) => {
            const url = new URL(`${ICONIFY_API_URL}/${prefix}.json`);

            url.searchParams.set("icons", chunk.join(","));

            return fetchIconSetJson(url.toString(), DEFAULT_TIMEOUT);
          },
          { concurrency: "unbounded" },
        ).pipe(
          Effect.map((responses) => {
            const iconSets = responses.filter(
              (iconSet): iconSet is IconifyJSON => iconSet !== null,
            );

            return iconSets.length > 0 ? iconSets.reduce(mergeIconSets) : null;
          }),
        ),

      fetchCollection: (prefix) =>
        fetchIconSetJson(
          `${ICON_SETS_URL}/${prefix}.json`,
          DEFAULT_COLLECTION_TIMEOUT,
        ),
    });
  }),
);
