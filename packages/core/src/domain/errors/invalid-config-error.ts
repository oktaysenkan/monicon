import { Schema } from "effect";
import { printAsError } from "./print-as-error";

/**
 * The merged config doesn't have the right shape. `path` is where, such as "network.retries" or
 * "icons.1" (empty for the config itself), and `reason` what is wrong there.
 */
export class InvalidConfigError extends Schema.TaggedError<InvalidConfigError>()(
  "InvalidConfigError",
  {
    path: Schema.String,
    reason: Schema.String,
  },
) {
  static {
    printAsError(this);
  }

  override message = this.path
    ? `Invalid config at "${this.path}": ${this.reason}.`
    : `Invalid config: ${this.reason}.`;
}
