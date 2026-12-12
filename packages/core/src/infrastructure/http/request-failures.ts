import { Schema } from "effect";
import type { HttpClientError } from "effect/http/HttpClientError";

/** No usable response arrived: a network error, a body that failed, or a timeout. Retried. */
export class RequestFailure extends Schema.TaggedError<RequestFailure>()(
  "RequestFailure",
  {
    cause: Schema.Unknown,
  },
) {}

/** A 5xx or 429 response from Iconify, which a later attempt may not get. Retried. */
export class RetryableStatus extends Schema.TaggedError<RetryableStatus>()(
  "RetryableStatus",
  {
    status: Schema.Number,
  },
) {}

/**
 * A 5xx or 429 response to the loader `fetch`, kept to return it once the retries are spent.
 * Retried.
 */
export class RetryableResponse extends Schema.TaggedError<RetryableResponse>()(
  "RetryableResponse",
  {
    response: Schema.instanceOf(Response),
  },
) {}

/** The error behind an `HttpClient` failure, such as the `TypeError` of `fetch`. */
export const causeOf = (error: HttpClientError): unknown =>
  ("cause" in error.reason &&
    error.reason.cause !== undefined &&
    error.reason.cause) ||
  error;
