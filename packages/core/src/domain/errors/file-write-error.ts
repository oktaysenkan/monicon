import { Schema } from "effect";
import { describeCause } from "./describe-cause";
import { printAsError } from "./print-as-error";

/** Writing a generated file failed. */
export class FileWriteError extends Schema.TaggedError<FileWriteError>()(
  "FileWriteError",
  {
    path: Schema.String,
    cause: Schema.Unknown,
  },
) {
  static {
    printAsError(this);
  }

  override message = `Unable to write "${this.path}". ${describeCause(this.cause)}`;
}
