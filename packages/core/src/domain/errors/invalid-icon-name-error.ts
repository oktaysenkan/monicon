import { Schema } from "effect";
import { printAsError } from "./print-as-error";

/**
 * An entry in `icons` is not "prefix:name". Only fixing the config helps.
 */
export class InvalidIconNameError extends Schema.TaggedError<InvalidIconNameError>()(
  "InvalidIconNameError",
  {
    input: Schema.String,
  },
) {
  static {
    printAsError(this);
  }

  override message = `Invalid icon format: ${this.input}. Expected format: "prefix:name"`;
}
