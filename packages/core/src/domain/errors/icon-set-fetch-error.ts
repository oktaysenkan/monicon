import { Schema } from "effect";
import { describeCause } from "./describe-cause";
import { printAsError } from "./print-as-error";

/**
 * An Iconify request still fails after its retries. `status` is the HTTP status of the last
 * response, or `null` when there was none (network error, timeout).
 */
export class IconSetFetchError extends Schema.TaggedError<IconSetFetchError>()(
  "IconSetFetchError",
  {
    url: Schema.String,
    status: Schema.NullOr(Schema.Number),
    cause: Schema.optional(Schema.Unknown),
  },
) {
  static {
    printAsError(this);
  }

  override message =
    this.status === null
      ? `Request to "${this.url}" failed. ${describeCause(this.cause)}`
      : this.status >= 200 && this.status < 300
        ? `Unable to parse the response from "${this.url}".`
        : `Request to "${this.url}" failed with status ${this.status}.`;
}
