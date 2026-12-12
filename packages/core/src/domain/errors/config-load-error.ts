import { Schema } from "effect";
import { describeCause } from "./describe-cause";
import { printAsError } from "./print-as-error";

/** The config file exists but can't be loaded: a syntax error or a module that throws. */
export class ConfigLoadError extends Schema.TaggedError<ConfigLoadError>()(
  "ConfigLoadError",
  {
    filepath: Schema.String,
    cause: Schema.Unknown,
  },
) {
  static {
    printAsError(this);
  }

  override message = `Unable to load the config file "${this.filepath}". ${describeCause(this.cause)}`;
}
