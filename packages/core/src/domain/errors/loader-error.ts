import { describeCause } from "./describe-cause";
import { MoniconErrorClass } from "./monicon-error-class";

/** A loader function threw or rejected. */
export class LoaderError extends MoniconErrorClass("LoaderError")<{
  readonly loader: string;
  readonly cause: unknown;
}> {
  override get message() {
    return `The "${this.loader}" loader failed. ${describeCause(this.cause)}`;
  }
}
