import { describeCause } from "./describe-cause";
import { MoniconErrorClass } from "./monicon-error-class";

/** Writing a generated file failed. */
export class FileWriteError extends MoniconErrorClass("FileWriteError")<{
  readonly path: string;
  readonly cause: unknown;
}> {
  override get message() {
    return `Unable to write "${this.path}". ${describeCause(this.cause)}`;
  }
}
