import { Data } from "effect";
import type { HttpClientError } from "effect/http/HttpClientError";

/** No usable response arrived: a network error, a body that failed, or a timeout. Retried. */
export class RequestFailure extends Data.TaggedError("RequestFailure")<{ readonly cause: unknown }> {}

/** A 5xx or 429 response, which a later attempt may not get. Retried. */
export class RetryableStatus extends Data.TaggedError("RetryableStatus")<{ readonly response: Response | null; readonly status: number }> {}

/** The error behind an `HttpClient` failure, such as the `TypeError` of `fetch`. */
export const causeOf = (error: HttpClientError): unknown =>
  ("cause" in error.reason && error.reason.cause !== undefined && error.reason.cause) || error;
