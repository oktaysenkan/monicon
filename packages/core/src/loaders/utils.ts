import { Result } from "effect";
import { parseSync } from "svgson";

/** Whether a string is an SVG document: valid markup whose root element is `<svg>`. */
export const isValidSvg = (svg: string) =>
  Result.getOrNull(Result.try(() => parseSync(svg)))?.name === "svg";

/**
 * Like `Result.try`, for a function returning a Promise: resolves with a failure instead of
 * rejecting, whether `evaluate` throws or its Promise rejects. Loaders can't run Effects.
 */
export const tryPromise = <A>(
  evaluate: () => PromiseLike<A>
): Promise<Result.Result<A, unknown>> =>
  Promise.resolve()
    .then(evaluate)
    .then(
      (value) => Result.succeed(value),
      (error: unknown) => Result.fail(error)
    );
