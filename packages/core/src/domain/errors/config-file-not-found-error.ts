import { Schema } from "effect";
import { printAsError } from "./print-as-error";

/** `configFile` is `"required"` and no config file exists. */
export class ConfigFileNotFoundError extends Schema.TaggedError<ConfigFileNotFoundError>()(
  "ConfigFileNotFoundError",
  {},
) {
  static {
    printAsError(this);
  }

  override message =
    "No config file found, please create a config file (monicon.config.ts). See https://monicon.dev/docs/configuration/overview for more information.";
}
