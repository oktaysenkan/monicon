import { Schema } from "effect";
import { describeCause } from "./describe-cause";
import { printAsError } from "./print-as-error";

/** A loader function threw or rejected. */
export class LoaderError extends Schema.TaggedError<LoaderError>()(
  "LoaderError",
  {
    loader: Schema.String,
    cause: Schema.Unknown,
  },
) {
  static {
    printAsError(this);
  }

  override message = `The "${this.loader}" loader failed. ${describeCause(this.cause)}`;
}
