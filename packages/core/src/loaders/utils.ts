import { Effect, Result, Schema } from "effect";
import { parseSync } from "svgson";

/** Whether a string is an SVG document: valid markup whose root element is `<svg>`. */
export const isValidSvg = (svg: string) =>
  Result.getOrNull(Result.try(() => parseSync(svg)))?.name === "svg";

/** Something a loader skips, with the warning it logs. */
export class Skipped extends Schema.TaggedError<Skipped>()("Skipped", {
  message: Schema.String,
}) {}

/** Request `url`; fails with the warning to log when the request fails or its status isn't ok. */
export const request = (
  fetch: typeof globalThis.fetch,
  url: string,
  options: RequestInit | undefined,
) =>
  Effect.tryPromise({
    try: () => fetch(url, options),
    catch: () => new Skipped({ message: `Request to "${url}" failed.` }),
  }).pipe(
    Effect.filterOrFail(
      (response) => response.ok,
      (response) =>
        new Skipped({
          message: `Request to "${url}" failed with status ${response.status}.`,
        }),
    ),
  );

/** Read the body of the response from `url`; fails with the warning to log when that fails. */
export const readBody = <A>(url: string, read: () => Promise<A>) =>
  Effect.tryPromise({
    try: read,
    catch: () =>
      new Skipped({ message: `Unable to parse response from "${url}".` }),
  });
